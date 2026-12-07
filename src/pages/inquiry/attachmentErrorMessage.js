// 사진 올리기·지우기 실패를 학생용 문구로 바꾼다. 서버 원문(data.message)은 쓰지 않는다.
// inquiryErrorMessage 의 기본 문구('문의 처리에 실패했습니다')는 사진 실패에 맞지 않아 따로 둔다.
export const UPLOAD_FAILED_MESSAGE = '사진을 올리지 못했습니다.';
export const DELETE_FAILED_MESSAGE = '사진을 지우지 못했습니다.';
export const UNAVAILABLE_TITLE =
  '사진 기능을 지금 쓸 수 없어 문의만 접수했습니다.';

const TYPE_MESSAGE = 'JPEG, PNG, WebP 사진만 올릴 수 있습니다.';
const SIZE_MESSAGE = '사진이 너무 큽니다. 다른 사진을 골라 주세요.';
const BUSY_MESSAGE =
  '사진을 처리하는 요청이 많습니다. 잠시 뒤 다시 올려 주세요.';

const COMMON_MESSAGES = {
  'INQUIRY-001': '문의를 찾을 수 없습니다.',
  'INQUIRY-003': '답변이 끝난 문의에는 사진을 올리거나 지울 수 없습니다.',
};

const UPLOAD_MESSAGES = {
  'AUTH-002': '본인 문의에만 사진을 올릴 수 있습니다.',
  'INQUIRY-008': '사진은 한 문의에 3장까지 올릴 수 있습니다.',
  'INQUIRY-006': TYPE_MESSAGE,
  'CLIENT-007': TYPE_MESSAGE,
  'INQUIRY-007': 'HEIC 사진은 올릴 수 없습니다. 다른 사진을 골라 주세요.',
  'INQUIRY-009': SIZE_MESSAGE,
  'CLIENT-011': SIZE_MESSAGE,
  'INQUIRY-011': BUSY_MESSAGE,
  'SYS-002': BUSY_MESSAGE,
  // 문의 한 건의 저장본 바이트 합계 상한. 서버가 저장본이 올린 파일보다 커지지 않게 다시 쓰므로 우리 화면이
  // 줄인 3장은 보통 들어간다. 수정에서 바꿔 끼우면 지울 사진도 올리는 순간에는 합계에 든다.
  'INQUIRY-012':
    '문의 한 건에 올릴 수 있는 사진 용량을 넘었습니다. 올린 사진을 지우거나 다른 사진을 골라 주세요.',
  'CLIENT-010': '다른 요청과 겹쳐 사진을 올리지 못했습니다. 다시 올려 주세요.',
};

const DELETE_MESSAGES = {
  'AUTH-002': '본인 문의의 사진만 지울 수 있습니다.',
};

// 코드가 빠졌거나 모르는 코드면 상태로 한 번 더 가른다. 1MB 를 넘겨 nginx 가 끊은 413 은
// CORS 헤더가 없어 브라우저에서 응답 없음이 되므로 여기에 오지 않는다.
const UPLOAD_STATUS_MESSAGES = {
  413: SIZE_MESSAGE,
  415: TYPE_MESSAGE,
  503: BUSY_MESSAGE,
};

// 인터셉터가 세션 만료로 확정한 오류는 SessionExpiryWatcher 가 안내하므로 null 을 돌려 스낵바를 생략하게 한다.
export const attachmentErrorMessage = (error, action = 'upload') => {
  if (error?.sessionExpired) return null;
  const code = error?.response?.data?.code;
  const normalized = typeof code === 'string' ? code.trim() : null;

  if (COMMON_MESSAGES[normalized]) return COMMON_MESSAGES[normalized];
  if (action === 'delete') {
    return DELETE_MESSAGES[normalized] ?? DELETE_FAILED_MESSAGE;
  }
  return (
    UPLOAD_MESSAGES[normalized] ??
    UPLOAD_STATUS_MESSAGES[error?.response?.status] ??
    UPLOAD_FAILED_MESSAGE
  );
};

const DEVICE_FAILED_MESSAGE =
  '이 기기에서 사진을 줄이지 못했습니다. 크기가 큰 사진이면 다른 사진을 골라 주세요.';
const NOT_SMALL_ENOUGH_MESSAGE = '사진을 충분히 줄이지 못해 올릴 수 없습니다.';
const UNDECODABLE_MESSAGE = '사진 파일로 읽을 수 없습니다.';

// 브라우저에서 줄이다 거절한 이유(compressPhoto 의 reason). 서버에 보내기 전이다.
const REJECT_MESSAGES = {
  heic: 'HEIC 사진은 이 브라우저에서 줄일 수 없어 올릴 수 없습니다. 다른 사진을 골라 주세요.',
  undecodable: UNDECODABLE_MESSAGE,
  'decode-failed': DEVICE_FAILED_MESSAGE,
  'encode-failed': DEVICE_FAILED_MESSAGE,
  'too-large': NOT_SMALL_ENOUGH_MESSAGE,
  'source-too-large': NOT_SMALL_ENOUGH_MESSAGE,
};

export const rejectReasonMessage = reason =>
  REJECT_MESSAGES[reason] ?? UNDECODABLE_MESSAGE;

const TITLE_PREFIX = {
  create: '문의는 접수됐지만 ',
  update: '문의는 수정됐지만 ',
  photos: '',
};

// 상세 화면의 안내 상자에 넘길 값. history.state 는 구조화 복제라 함수가 든 config 를 품은 axios 오류를
// 넣으면 DataCloneError 로 이동 자체가 실패한다. 그래서 문자열·불리언만 담는다.
// mode: create(접수), update(본문 PATCH 를 보낸 수정), photos(본문이 그대로라 PATCH 를 건너뛴 수정),
// unavailable(사진 API 가 없는 서버).
export const attachmentNotice = ({ mode, result }) => {
  if (mode === 'unavailable') {
    return { mode, title: UNAVAILABLE_TITLE, retryable: false };
  }
  const failedUploads = result?.failedUploads ?? [];
  const failedDeletes = result?.failedDeletes ?? [];
  const kept = result?.keptDeletes ?? 0;
  const prefix = TITLE_PREFIX[mode] ?? '';
  const notice = { mode, retryable: true };

  if (failedUploads.length > 0) {
    notice.title = `${prefix}사진 ${failedUploads.length}장을 올리지 못했습니다.`;
    if (failedDeletes.length > 0) {
      notice.deleteLine = `사진 ${failedDeletes.length}장을 지우지 못했습니다.`;
    }
  } else {
    notice.title = `${prefix}사진 ${failedDeletes.length}장을 지우지 못했습니다.`;
  }
  if (kept > 0) {
    notice.keptLine = `지우려던 사진 ${kept}장은 그대로 두었습니다.`;
  }

  // 이유 한 줄은 첫 실패의 문구다. 학생이 먼저 알고 싶은 것은 올리지 못한 이유라 업로드를 먼저 본다.
  const reason = failedUploads[0]
    ? attachmentErrorMessage(failedUploads[0].error, 'upload')
    : failedDeletes[0]
      ? attachmentErrorMessage(failedDeletes[0].error, 'delete')
      : null;
  if (reason) notice.reason = reason;
  return notice;
};

export const countAttachmentFailures = result =>
  (result?.failedUploads?.length ?? 0) + (result?.failedDeletes?.length ?? 0);

// 세션이 만료돼 멈췄으면 SessionExpiryWatcher 가 로그인 화면으로 보낸다. 폼은 안내를 띄우지 않는다.
export const stoppedBySessionExpiry = result =>
  [...(result?.failedUploads ?? []), ...(result?.failedDeletes ?? [])].some(
    item => item?.error?.sessionExpired,
  );
