import {
  FALLBACK_LONG_EDGE,
  JPEG_QUALITIES,
  MAX_LONG_EDGE,
  MAX_SOURCE_BYTES,
  MAX_UPLOAD_BYTES,
} from './attachmentLimits';
import { readHeadBytes, sniffImageKind } from './imageSniff';

// 긴 변을 max 로 맞춘 정수 크기. 이미 작으면 키우지 않는다.
export const fitWithin = (width, height, max) => {
  const longEdge = Math.max(width, height);
  if (longEdge <= max) return { width, height };
  const scale = max / longEdge;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

const loadInto = (img, url) =>
  new Promise(resolve => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });

// toBlob 은 캔버스 메모리가 모자라면 null 을 넘긴다. 던지는 브라우저도 있어 null 로 모은다.
const toJpegBlob = (canvas, quality) =>
  new Promise(resolve => {
    try {
      canvas.toBlob(blob => resolve(blob ?? null), 'image/jpeg', quality);
    } catch {
      resolve(null);
    }
  });

// 한 크기로 그린 뒤 품질을 차례로 낮춰 처음으로 상한 아래가 된 결과를 돌려준다.
// encoded 는 toBlob 이 한 번이라도 결과를 냈는지다 — 모두 null 이면 크기가 아니라 인코딩 실패다.
const encodeAt = async (img, canvas, maxEdge) => {
  const { width, height } = fitWithin(
    img.naturalWidth,
    img.naturalHeight,
    maxEdge,
  );
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return { width, height, blob: null, encoded: false };
  // 투명 PNG 가 JPEG 에서 검정이 되지 않게 흰 바탕을 먼저 칠한다.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(img, 0, 0, width, height);

  let encoded = false;
  for (const quality of JPEG_QUALITIES) {
    const blob = await toJpegBlob(canvas, quality);
    if (!blob) continue;
    encoded = true;
    if (blob.size <= MAX_UPLOAD_BYTES) return { width, height, blob, encoded };
  }
  return { width, height, blob: null, encoded };
};

// 사진을 캔버스로 다시 그려 JPEG 로 줄인다. EXIF 회전은 브라우저가 디코딩 때 적용한 결과를 그대로 쓰고,
// 캔버스 출력에는 EXIF·GPS 가 없다. 호출자는 한 번에 한 장만 넘긴다(폰 탭 메모리).
export const compressPhoto = async file => {
  if (file.size > MAX_SOURCE_BYTES) {
    return { ok: false, reason: 'source-too-large' };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  const canvas = document.createElement('canvas');
  try {
    const decoded = await loadInto(img, url);
    if (!decoded || !img.naturalWidth || !img.naturalHeight) {
      // 형식은 맞는데 열지 못했으면 이 기기의 문제(큰 사진의 메모리 부족이 흔하다)로 따로 안내한다.
      const kind = sniffImageKind(await readHeadBytes(file));
      if (kind === 'heic') return { ok: false, reason: 'heic' };
      if (kind === 'other') return { ok: false, reason: 'undecodable' };
      return { ok: false, reason: 'decode-failed' };
    }

    const first = await encodeAt(img, canvas, MAX_LONG_EDGE);
    if (first.blob) {
      return {
        ok: true,
        blob: first.blob,
        width: first.width,
        height: first.height,
      };
    }
    let encoded = first.encoded;
    // 이미 1600 이하였으면 같은 크기로 다시 그려도 결과가 같다.
    if (Math.max(first.width, first.height) > FALLBACK_LONG_EDGE) {
      const second = await encodeAt(img, canvas, FALLBACK_LONG_EDGE);
      if (second.blob) {
        return {
          ok: true,
          blob: second.blob,
          width: second.width,
          height: second.height,
        };
      }
      encoded = encoded || second.encoded;
    }
    return { ok: false, reason: encoded ? 'too-large' : 'encode-failed' };
  } finally {
    URL.revokeObjectURL(url);
    img.onload = null;
    img.onerror = null;
    img.src = '';
    // iOS 는 살아 있는 캔버스 면적의 합에 상한이 있다. 크기를 0 으로 내려 바로 돌려준다.
    canvas.width = 0;
    canvas.height = 0;
  }
};
