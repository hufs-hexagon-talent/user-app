import { useCallback } from 'react';
import { useRecoilState } from 'recoil';
import { authState } from './authState';
import { broadcastAuth, forgetTabAccount } from './authSync';
import { bumpAuthEpoch } from '../api/authEpoch';
import { apiClient } from '../api/client';
import { queryClient } from '../queryClient';
import { clearInquiryDraft } from '../pages/inquiry/inquiryDraft';
import { clearPasswordResetToken } from '../pages/password/passwordResetToken';
import { loginErrorMessage } from './loginErrorMessage';

const useAuth = () => {
  const [auth, setAuth] = useRecoilState(authState);

  const loggedIn = auth.isAuthenticated;

  const login = useCallback(
    async ({ id, password }) => {
      // 앞 계정이 보내 둔 요청이 이 로그인으로 받은 쿠키를 써서 다시 나가지 않게 한다.
      bumpAuthEpoch();
      try {
        const response = await apiClient.post('/auth/login', {
          username: id,
          password,
        });

        const data = response?.data?.data;
        const isPasswordChangeRequired = Boolean(
          data?.isPasswordChangeRequired,
        );

        // 이전 계정의 조회 결과(이름·예약·출석 QR)가 남으면 다음 계정에게 보인다
        queryClient.clear();
        // 문의 접수 초안도 같다. 세션 만료 뒤에는 다시 로그인하므로 여기서 지운다.
        clearInquiryDraft();
        // 로그인했으면 받아 둔 비밀번호 재설정 토큰은 쓸 일이 없다.
        clearPasswordResetToken();
        // 비운 탭은 어느 계정의 데이터도 들고 있지 않다. 새 계정은 라우터가 적는다.
        forgetTabAccount();
        // 쿠키는 서버가 Set-Cookie로 심어줌. 프론트는 상태만 갱신.
        setAuth({ isAuthenticated: true });
        // 다른 탭이 다른 계정의 화면을 들고 있으면 계정을 확인해 내리게 알린다.
        broadcastAuth('login');

        return {
          isPasswordChangeRequired,
          message: response?.data?.message,
        };
      } catch (error) {
        // 비밀번호 오류·요청 제한·서버·네트워크 문제를 구분해 안내한다.
        // 서버 원문은 학생에게 그대로 보여주지 않는다.
        throw new Error(loginErrorMessage(error));
      }
    },
    [setAuth],
  );

  const logout = useCallback(async () => {
    // 로그아웃 뒤에 401 을 받은 요청이 다음 사람의 쿠키로 다시 나가지 않게 한다.
    bumpAuthEpoch();
    try {
      // 망이 느릴 때 15초를 기다리게 하지 않는다. 실패해도 finally 가 정리한다.
      await apiClient.post('/auth/logout', null, { timeout: 5000 });
    } finally {
      // 요청이 실패해도 화면 상태와 계정 캐시는 정리한다.
      // 서버 쿠키가 남아 있으면 다음 부팅 복원에서 다시 로그인 상태가 된다.
      setAuth({ isAuthenticated: false });
      queryClient.clear();
      clearInquiryDraft();
      clearPasswordResetToken();
      // 다른 탭에 남은 이 계정의 화면도 내리게 알린다.
      broadcastAuth('logout');
    }
  }, [setAuth]);

  return { ...auth, loggedIn, login, logout };
};

export default useAuth;
