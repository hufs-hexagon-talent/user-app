import { vi } from 'vitest';
import { MAX_SOURCE_BYTES, MAX_UPLOAD_BYTES } from './attachmentLimits';
import { compressPhoto, fitWithin } from './imageCompress';

// jsdom 에는 이미지 디코딩과 canvas 가 없다. Image 와 canvas 를 대역으로 바꿔 흐름만 본다.
let decodeSize;
let canvases;
let toBlobSizes;
let originalImage;
let originalCreateElement;

class FakeImage {
  set src(value) {
    this.currentSrc = value;
    if (!value) return;
    setTimeout(() => {
      if (decodeSize) {
        this.naturalWidth = decodeSize.width;
        this.naturalHeight = decodeSize.height;
        this.onload?.();
      } else {
        this.onerror?.();
      }
    }, 0);
  }

  get src() {
    return this.currentSrc;
  }
}

const makeCanvas = () => {
  const calls = [];
  const context = {
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    drawImage: (...args) => calls.push(['drawImage', ...args.slice(1)]),
  };
  const canvas = {
    width: 300,
    height: 150,
    calls,
    sizes: [],
    getContext: () => context,
    toBlob: (callback, type, quality) => {
      canvas.sizes.push([canvas.width, canvas.height]);
      calls.push(['toBlob', type, quality]);
      const size = toBlobSizes.shift();
      callback(size == null ? null : { size, type });
    },
  };
  canvases.push(canvas);
  return canvas;
};

const jpegFile = () =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'a.jpg');

beforeEach(() => {
  decodeSize = { width: 4032, height: 3024 };
  canvases = [];
  toBlobSizes = [];
  originalImage = global.Image;
  global.Image = FakeImage;
  originalCreateElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag, options) =>
    tag === 'canvas' ? makeCanvas() : originalCreateElement(tag, options),
  );
  URL.createObjectURL = vi.fn(() => 'blob:source');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  global.Image = originalImage;
  vi.restoreAllMocks();
});

describe('fitWithin', () => {
  it('긴 변을 맞추고 작은 사진은 키우지 않는다', () => {
    expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 });
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });
});

describe('compressPhoto', () => {
  // 투명 PNG 가 JPEG 에서 검정이 되지 않게 흰 바탕을 먼저 칠한다.
  it('흰 바탕을 칠한 뒤 긴 변 2048 로 그린다', async () => {
    toBlobSizes = [500000];

    const result = await compressPhoto(jpegFile());

    expect(result).toMatchObject({ ok: true, width: 2048, height: 1536 });
    const [canvas] = canvases;
    const names = canvas.calls.map(call => call[0]);
    expect(names.indexOf('fillRect')).toBeLessThan(names.indexOf('drawImage'));
    expect(canvas.calls.find(call => call[0] === 'drawImage')).toEqual([
      'drawImage',
      0,
      0,
      2048,
      1536,
    ]);
  });

  it('품질을 낮추다가 처음으로 상한 이하가 된 결과에서 멈추고, null 이면 다음 품질로 간다', async () => {
    toBlobSizes = [MAX_UPLOAD_BYTES + 1, null, MAX_UPLOAD_BYTES, 1];

    const result = await compressPhoto(jpegFile());

    expect(result.ok).toBe(true);
    expect(result.blob.size).toBe(MAX_UPLOAD_BYTES);
    expect(
      canvases[0].calls.filter(call => call[0] === 'toBlob').map(c => c[2]),
    ).toEqual([0.85, 0.75, 0.65]);
  });

  it('2048 에서 모두 넘으면 1600 으로 다시 그려 한 번 더 하고, 그래도 넘으면 too-large', async () => {
    toBlobSizes = Array(10).fill(MAX_UPLOAD_BYTES + 1);

    const result = await compressPhoto(jpegFile());

    expect(result).toEqual({ ok: false, reason: 'too-large' });
    expect(canvases[0].sizes.slice(0, 5)).toEqual(Array(5).fill([2048, 1536]));
    expect(canvases[0].sizes.slice(5)).toEqual(Array(5).fill([1600, 1200]));
  });

  it('1600 에서 들어가면 그 결과를 돌려준다', async () => {
    toBlobSizes = [...Array(5).fill(MAX_UPLOAD_BYTES + 1), 700000];

    await expect(compressPhoto(jpegFile())).resolves.toMatchObject({
      ok: true,
      width: 1600,
      height: 1200,
    });
  });

  it('모든 toBlob 이 null 이면 크기가 아니라 encode-failed 다', async () => {
    toBlobSizes = Array(10).fill(null);

    await expect(compressPhoto(jpegFile())).resolves.toEqual({
      ok: false,
      reason: 'encode-failed',
    });
  });

  it.each([
    [
      'HEIC',
      [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63],
      'heic',
    ],
    ['JPEG', [0xff, 0xd8, 0xff, 0xe0], 'decode-failed'],
    ['PNG', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'decode-failed'],
    ['그 밖', [0x3c, 0x68, 0x74, 0x6d, 0x6c], 'undecodable'],
  ])('디코딩이 실패하면 머리 바이트로 가른다(%s)', async (_, head, reason) => {
    decodeSize = null;

    const result = await compressPhoto(new File([new Uint8Array(head)], 'x'));

    expect(result).toEqual({ ok: false, reason });
    expect(canvases[0].calls).toEqual([]);
  });

  it('40MiB 를 넘는 원본은 디코딩하지 않는다', async () => {
    const big = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'big.jpg');
    Object.defineProperty(big, 'size', { value: MAX_SOURCE_BYTES + 1 });

    await expect(compressPhoto(big)).resolves.toEqual({
      ok: false,
      reason: 'source-too-large',
    });
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(canvases).toHaveLength(0);
  });

  it('정확히 40MiB 인 원본은 디코딩한다', async () => {
    toBlobSizes = [500000];
    const edge = jpegFile();
    Object.defineProperty(edge, 'size', { value: MAX_SOURCE_BYTES });

    await expect(compressPhoto(edge)).resolves.toMatchObject({ ok: true });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  // iOS 는 살아 있는 캔버스 면적의 합에 상한이 있다.
  it('끝나면 캔버스 크기를 0 으로 내리고 object URL 을 푼다', async () => {
    toBlobSizes = [1000];

    await compressPhoto(jpegFile());

    expect(canvases[0].width).toBe(0);
    expect(canvases[0].height).toBe(0);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:source');
  });

  it('실패해도 캔버스와 object URL 을 정리한다', async () => {
    decodeSize = null;

    await compressPhoto(jpegFile());

    expect(canvases[0].width).toBe(0);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:source');
  });
});
