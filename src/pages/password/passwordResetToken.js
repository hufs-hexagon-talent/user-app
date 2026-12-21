// 이메일 인증을 통과해 받은 비밀번호 재설정 토큰. 이 탭의 메모리에만 둔다.
// 전에는 sessionStorage 에 두어, 재설정을 하다 만 탭에 토큰이 남았다. 공용 PC 에서 다음 사람이
// 재설정 화면 주소로 들어가면 앞 학생의 비밀번호를 바꿀 수 있었다.
// 그래서 재설정 화면을 벗어나거나(router.jsx), 로그인·로그아웃하거나, 페이지를 떠나면 버린다.
// 새로고침하면 토큰이 없으므로 이메일 인증부터 다시 한다.
const LEGACY_STORAGE_KEY = 'pwResetToken';

let token = null;
let pagehideBound = false;
const listeners = new Set();

const notify = () => listeners.forEach(listener => listener());

// 이전 버전이 탭에 남긴 값을 지운다.
const removeLegacyToken = () => {
  try {
    sessionStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 남은 값도 없다.
  }
};

export const getPasswordResetToken = () => token;

export const hasPasswordResetToken = () => token !== null;

// useSyncExternalStore 용. 토큰이 생기거나 사라지면 라우터가 재설정 화면 라우트를 다시 정한다.
export const subscribePasswordResetToken = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const clearPasswordResetToken = () => {
  removeLegacyToken();
  if (token === null) return;
  token = null;
  notify();
};

export const setPasswordResetToken = value => {
  // 다른 사이트로 나갔다가 뒤로 가기로 돌아오면 브라우저가 메모리째 되살린 화면을 보여 준다.
  // 페이지를 떠날 때 버려 두면 되살아난 화면에 토큰이 없다. 연결 오류 화면처럼 라우터가 없는 동안에도
  // 동작해야 하므로 컴포넌트가 아니라 여기서 한 번 건다.
  if (!pagehideBound) {
    window.addEventListener('pagehide', clearPasswordResetToken);
    pagehideBound = true;
  }
  token = typeof value === 'string' && value !== '' ? value : null;
  notify();
};
