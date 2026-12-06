// 파일 머리 바이트로 형식을 가린다. 확장자와 file.type 은 믿지 않는다(브라우저·OS 마다 다르게 붙는다).
// HEIC 브랜드는 서버(INQUIRY-007)와 같은 10개다. AVIF(주 브랜드 avif)는 브라우저가 읽으므로 other 다.
const HEIC_BRANDS = [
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
];

const ascii = (bytes, start, end) =>
  String.fromCharCode(...bytes.subarray(start, end));

const startsWith = (bytes, signature) =>
  bytes.length >= signature.length &&
  signature.every((value, index) => bytes[index] === value);

export const sniffImageKind = bytes => {
  if (!(bytes instanceof Uint8Array)) return 'other';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return 'png';
  if (bytes.length < 12) return 'other';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP')
    return 'webp';
  if (
    ascii(bytes, 4, 8) === 'ftyp' &&
    HEIC_BRANDS.includes(ascii(bytes, 8, 12))
  )
    return 'heic';
  return 'other';
};

// jsdom 16 과 옛 Safari 에는 Blob.arrayBuffer 가 없어 FileReader 로 읽는다. 읽지 못하면 빈 배열이다 —
// 호출자는 판정 실패(other)로 다룬다.
export const readHeadBytes = (file, n = 16) =>
  new Promise(resolve => {
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result));
      reader.onerror = () => resolve(new Uint8Array(0));
      reader.readAsArrayBuffer(file.slice(0, n));
    } catch {
      resolve(new Uint8Array(0));
    }
  });
