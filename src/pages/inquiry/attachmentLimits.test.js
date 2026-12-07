import {
  FALLBACK_LONG_EDGE,
  JPEG_QUALITIES,
  MAX_ATTACHMENTS,
  MAX_LONG_EDGE,
  MAX_SOURCE_BYTES,
  MAX_UPLOAD_BYTES,
  PHOTO_ACCEPT,
} from './attachmentLimits';

// 다른 테스트는 이 상수를 import 해 쓰므로 값이 바뀌어도 함께 따라간다. 서버·앞단과 맞춘 계약 값(설계 3.4)은
// 여기서 숫자 그대로 고정한다.
describe('attachmentLimits', () => {
  // 900KB(921,600B)면 서버 파일 상한과 같아져 multipart 머리를 더한 큰 사진이 모두 413 이 된다.
  it('업로드 상한은 870,400 바이트다', () => {
    expect(MAX_UPLOAD_BYTES).toBe(870400);
    expect(MAX_UPLOAD_BYTES).toBeLessThan(921600);
  });

  it('원본 디코딩 상한은 41,943,040 바이트다', () => {
    expect(MAX_SOURCE_BYTES).toBe(41943040);
  });

  it('장수, 긴 변, 다시 줄이는 긴 변, 품질 순서가 설계와 같다', () => {
    expect(MAX_ATTACHMENTS).toBe(3);
    expect(MAX_LONG_EDGE).toBe(2048);
    expect(FALLBACK_LONG_EDGE).toBe(1600);
    expect(JPEG_QUALITIES).toEqual([0.85, 0.75, 0.65, 0.55, 0.45]);
  });

  // 형식을 좁혀야 Safari 가 HEIC 를 JPEG 로 바꿔 넘기고, macOS 는 첫 형식으로 바꾼다.
  it('고르기 형식은 jpeg 가 맨 앞이고 heic 가 없다', () => {
    expect(PHOTO_ACCEPT).toBe('image/jpeg,image/png,image/webp');
  });
});
