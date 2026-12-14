// 서버가 한 변 320 으로 다시 줄인다. 두 번 줄여 흐려지지 않도록 그 두 배까지만 보낸다.
// 640x640 JPEG 는 수백 KB 를 넘지 않아 서버 multipart 상한(900KB)에 걸리지 않는다.
export const OUTPUT_MAX_EDGE = 640;
export const JPEG_QUALITY = 0.9;

// 자를 영역(원본 픽셀)의 짧은 변으로 정사각형 한 변을 정한다. 원본보다 키우지 않는다.
export const outputEdge = area =>
  Math.max(
    1,
    Math.min(OUTPUT_MAX_EDGE, Math.round(Math.min(area.width, area.height))),
  );

export const loadImage = url =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image-load-failed'));
    img.src = url;
  });

// toBlob 은 캔버스 메모리가 모자라면 null 을 넘긴다. 던지는 브라우저도 있어 null 로 모은다.
const toJpegBlob = canvas =>
  new Promise(resolve => {
    try {
      canvas.toBlob(blob => resolve(blob ?? null), 'image/jpeg', JPEG_QUALITY);
    } catch {
      resolve(null);
    }
  });

// 학생이 고른 영역을 정사각형 JPEG 로 잘라 만든다. 원본 파일은 서버로 보내지 않는다.
// 사진은 로컬 파일(object URL)만 그린다. S3 주소를 캔버스에 그리면 CORS 설정이 필요하다.
export const cropToJpeg = async (url, area) => {
  const img = await loadImage(url);
  const edge = outputEdge(area);
  const canvas = document.createElement('canvas');
  canvas.width = edge;
  canvas.height = edge;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas-unavailable');
  // 투명 PNG 가 JPEG 에서 검정이 되지 않게 흰 바탕을 먼저 칠한다.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, edge, edge);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    img,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    edge,
    edge,
  );
  const blob = await toJpegBlob(canvas);
  if (!blob) throw new Error('encode-failed');
  return blob;
};
