// 프로필 사진 올리기와 지우기 실패를 학생용 문구로 바꾼다. 문의 사진처럼 서버 원문(data.message)은 쓰지 않는다.
export const UPLOAD_FAILED_MESSAGE = '사진을 저장하지 못했습니다. 다시 시도해 주세요.';
export const DELETE_FAILED_MESSAGE = '사진을 지우지 못했습니다. 다시 시도해 주세요.';
export const OPEN_FAILED_MESSAGE = '이 사진은 열 수 없습니다. 다른 사진을 골라 주세요.';
export const TOO_LARGE_SOURCE_MESSAGE = '사진 파일이 너무 큽니다. 다른 사진을 골라 주세요.';
export const DEVICE_FAILED_MESSAGE =
  '이 기기에서 사진을 자르지 못했습니다. 다른 사진을 골라 주세요.';

const TYPE_MESSAGE = 'JPEG, PNG 사진만 올릴 수 있습니다.';
const SIZE_MESSAGE = '사진이 너무 큽니다. 다른 사진을 골라 주세요.';
const BUSY_MESSAGE = '사진을 처리하는 요청이 많습니다. 잠시 뒤 다시 시도해 주세요.';
const UNAVAILABLE_MESSAGE = '지금은 프로필 사진을 바꿀 수 없습니다.';

const MESSAGES = {
  'USER-021': TYPE_MESSAGE,
  'USER-022': 'HEIC 사진은 올릴 수 없습니다. 다른 사진을 골라 주세요.',
  'USER-023': SIZE_MESSAGE,
  'USER-024': BUSY_MESSAGE,
  'USER-025': UNAVAILABLE_MESSAGE,
  'CLIENT-007': TYPE_MESSAGE,
  'CLIENT-011': SIZE_MESSAGE,
  'SYS-002': BUSY_MESSAGE,
};

// 코드가 빠졌거나 모르는 코드면 상태로 한 번 더 가른다.
const STATUS_MESSAGES = {
  413: SIZE_MESSAGE,
  415: TYPE_MESSAGE,
  503: BUSY_MESSAGE,
};

// 인터셉터가 세션 만료로 확정한 오류는 SessionExpiryWatcher 가 안내하므로 null 을 돌려 문구를 생략하게 한다.
export const profileImageErrorMessage = (error, action = 'upload') => {
  if (error?.sessionExpired) return null;
  const code = error?.response?.data?.code;
  const normalized = typeof code === 'string' ? code.trim() : null;
  if (MESSAGES[normalized]) return MESSAGES[normalized];
  if (STATUS_MESSAGES[error?.response?.status]) {
    return STATUS_MESSAGES[error.response.status];
  }
  return action === 'delete' ? DELETE_FAILED_MESSAGE : UPLOAD_FAILED_MESSAGE;
};
