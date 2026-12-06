// 문의 사진 첨부의 수치. 서버 계약(설계 3.4)과 같은 바이트 기준으로 적는다(1KB = 1024B).
export const MAX_ATTACHMENTS = 3;
// 업로드 파일 상한 870,400B. 서버 multipart 상한(파일 921,600B·요청 972,800B)과 앞단 nginx 1MB 안에
// multipart 머리까지 들어가게 둔다. 1MB 를 넘는 요청은 nginx 가 CORS 없는 HTML 로 끊어 화면이 원인을 모른다.
export const MAX_UPLOAD_BYTES = 850 * 1024;
export const MAX_LONG_EDGE = 2048;
// 긴 변 2048 에서 품질을 끝까지 낮춰도 넘으면 한 번 더 줄이는 크기다.
export const FALLBACK_LONG_EDGE = 1600;
export const JPEG_QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45];
// 이보다 큰 원본은 디코딩하지 않는다. 폰 탭이 메모리 부족으로 다시 열리는 것을 줄인다.
export const MAX_SOURCE_BYTES = 40 * 1024 * 1024;
// 형식을 좁혀 두어야 iOS·macOS Safari 가 HEIC 를 JPEG 로 바꿔 넘긴다. macOS 는 첫 형식으로 바꾸므로
// jpeg 가 맨 앞이다. image/heic 를 넣으면 Safari 17 이상은 오히려 HEIC 로 넘긴다.
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
