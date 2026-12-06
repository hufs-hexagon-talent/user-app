import { readHeadBytes, sniffImageKind } from './imageSniff';

const bytes = (...values) => new Uint8Array(values);
const ascii = text => [...text].map(char => char.charCodeAt(0));
// ISO BMFF 머리: 상자 크기 4바이트 + 'ftyp' + 주 브랜드 4바이트.
const ftyp = brand =>
  new Uint8Array([0, 0, 0, 24, ...ascii('ftyp'), ...ascii(brand), 0, 0, 0, 0]);

describe('sniffImageKind', () => {
  it('JPEG·PNG·WebP 를 머리 바이트로 가린다', () => {
    expect(sniffImageKind(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(
      sniffImageKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBe('png');
    expect(
      sniffImageKind(
        new Uint8Array([...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBP')]),
      ),
    ).toBe('webp');
  });

  // 서버(INQUIRY-007)와 같은 10개. 하나라도 빠지면 그 사진은 '파일로 읽을 수 없음' 으로 잘못 안내된다.
  it.each([
    'heic',
    'heix',
    'hevc',
    'hevx',
    'heim',
    'heis',
    'hevm',
    'hevs',
    'mif1',
    'msf1',
  ])('주 브랜드 %s 는 heic 다', brand => {
    expect(sniffImageKind(ftyp(brand))).toBe('heic');
  });

  // AVIF 는 브라우저가 읽으므로 HEIC 문구로 막지 않는다.
  it('AVIF 와 짧은 버퍼, 그 밖의 바이트는 other 다', () => {
    expect(sniffImageKind(ftyp('avif'))).toBe('other');
    expect(sniffImageKind(bytes(0xff, 0xd8))).toBe('other');
    expect(sniffImageKind(new Uint8Array(ascii('RIFF1234WEB')))).toBe('other');
    expect(sniffImageKind(new Uint8Array(ascii('<html><body>')))).toBe('other');
    expect(sniffImageKind(new Uint8Array(0))).toBe('other');
    expect(sniffImageKind(null)).toBe('other');
  });
});

describe('readHeadBytes', () => {
  it('파일 앞 n 바이트만 읽는다', async () => {
    const file = new File([new Uint8Array([1, 2, 3, 4, 5, 6])], 'a.bin');

    await expect(readHeadBytes(file, 4)).resolves.toEqual(
      new Uint8Array([1, 2, 3, 4]),
    );
  });

  it('읽지 못하면 빈 배열을 돌려준다', async () => {
    await expect(readHeadBytes({})).resolves.toEqual(new Uint8Array(0));
  });
});
