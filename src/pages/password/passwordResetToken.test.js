import { vi } from 'vitest';

import {
  clearPasswordResetToken,
  getPasswordResetToken,
  hasPasswordResetToken,
  setPasswordResetToken,
  subscribePasswordResetToken,
} from './passwordResetToken';

beforeEach(() => {
  clearPasswordResetToken();
  sessionStorage.clear();
});

describe('passwordResetToken', () => {
  it('넣은 토큰을 읽고, 지우면 없다', () => {
    expect(hasPasswordResetToken()).toBe(false);

    setPasswordResetToken('t-1');
    expect(getPasswordResetToken()).toBe('t-1');
    expect(hasPasswordResetToken()).toBe(true);

    clearPasswordResetToken();
    expect(getPasswordResetToken()).toBeNull();
    expect(hasPasswordResetToken()).toBe(false);
  });

  // 탭 저장소에 남으면 같은 탭의 다음 사람이 재설정 화면에서 꺼내 쓴다.
  it('토큰을 탭 저장소에 적지 않는다', () => {
    setPasswordResetToken('t-1');

    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('pwResetToken')).toBeNull();
  });

  it('이전 버전이 탭 저장소에 남긴 토큰을 지운다', () => {
    sessionStorage.setItem('pwResetToken', 'old');

    clearPasswordResetToken();

    expect(sessionStorage.getItem('pwResetToken')).toBeNull();
  });

  it('문자열이 아닌 값은 토큰으로 받지 않는다', () => {
    setPasswordResetToken(undefined);
    expect(hasPasswordResetToken()).toBe(false);

    setPasswordResetToken('');
    expect(hasPasswordResetToken()).toBe(false);
  });

  it('토큰이 생기거나 사라질 때만 구독자에게 알린다', () => {
    const listener = vi.fn();
    const unsubscribe = subscribePasswordResetToken(listener);

    setPasswordResetToken('t-1');
    expect(listener).toHaveBeenCalledTimes(1);
    clearPasswordResetToken();
    expect(listener).toHaveBeenCalledTimes(2);
    // 이미 없으면 다시 알리지 않는다. 라우터의 효과가 주소가 바뀔 때마다 지우기를 부른다.
    clearPasswordResetToken();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    setPasswordResetToken('t-2');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  // 다른 사이트로 나갔다가 뒤로 가기로 돌아오면 브라우저가 메모리째 되살린 화면을 보여 준다.
  it('페이지를 떠나면 토큰을 버린다', () => {
    setPasswordResetToken('t-1');

    window.dispatchEvent(new Event('pagehide'));

    expect(hasPasswordResetToken()).toBe(false);
  });
});
