import { vi } from 'vitest';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RecoilRoot } from 'recoil';
import RouterComponent from './router';
import { authState } from './hooks/authState';
import {
  clearPasswordResetToken,
  setPasswordResetToken,
} from './pages/password/passwordResetToken';

// 라우터가 보는 것은 useMe 결과와 로그인 상태뿐이다. 화면 구성은 무겁고 이 테스트의 대상이 아니라
// 판정에 쓰이는 훅만 대체하고, 도달 여부는 각 화면의 고유 문구로 확인한다.
vi.mock('react-simple-snackbar', () => ({
  useSnackbar: () => [vi.fn(), vi.fn()],
}));
vi.mock('./api/user.api', () => ({
  useMe: () => global.__me,
  isAuthError: () => false,
  useServiceRole: () => ({
    data: 'USER',
  }),
}));
vi.mock('./pages/password/LoggedInPassword', () => ({
  default: () => <div>비밀번호 변경 화면</div>,
}));
vi.mock('./pages/password/EmailVerify', () => ({
  default: ({ initialUsername }) => (
    <div>이메일 인증 화면 {initialUsername}</div>
  ),
}));
vi.mock('./pages/password/LoggedOutPassword', () => ({
  default: ({ loginNavigateOptions }) => (
    <div>
      비밀번호 재설정 화면{' '}
      {loginNavigateOptions?.state?.signOutAfterPasswordReset === true
        ? '재설정 뒤 로그아웃'
        : ''}
    </div>
  ),
}));
vi.mock('./pages/rooms/room/RoomPage', () => ({
  default: () => <div>예약 현황 화면</div>,
}));
vi.mock('./pages/notice/notice', () => ({
  default: () => <div>이용 규칙 화면</div>,
}));
vi.mock('./components/navbar/NavigationBar', () => ({
  default: () => null,
}));
vi.mock('./components/footer/Footer', () => ({
  default: () => null,
}));
vi.mock('./components/SessionExpiryWatcher', () => ({
  default: () => null,
}));
vi.mock('./components/ConnectionError', () => ({
  default: () => <div>연결 오류</div>,
}));
const renderAt = path => {
  window.history.pushState({}, '', path);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(
    <RecoilRoot
      initializeState={snap =>
        snap.set(authState, {
          isAuthenticated: true,
        })
      }>
      <QueryClientProvider client={queryClient}>
        <RouterComponent />
      </QueryClientProvider>
    </RecoilRoot>,
  );
};
const me = extra => ({
  data: {
    serviceRole: 'USER',
    ...extra,
  },
  status: 'success',
  error: null,
  refetch: vi.fn(),
});
beforeEach(() => {
  clearPasswordResetToken();
});
describe('기본 비밀번호 강제 변경', () => {
  test('비밀번호 변경이 필요하면 다른 주소로 들어와도 변경 화면으로 보낸다', async () => {
    global.__me = me({
      isPasswordChangeRequired: true,
    });
    renderAt('/check');
    await waitFor(() =>
      expect(screen.getByText('비밀번호 변경 화면')).toBeInTheDocument(),
    );
  });
  test('변경이 필요 없으면 원래 화면이 그대로 열린다', async () => {
    global.__me = me({
      isPasswordChangeRequired: false,
    });
    renderAt('/');
    await waitFor(() =>
      expect(screen.getByText('예약 현황 화면')).toBeInTheDocument(),
    );
  });
  test('잠긴 상태에서도 이용 규칙은 볼 수 있다', async () => {
    global.__me = me({
      isPasswordChangeRequired: true,
    });
    renderAt('/notice');
    await waitFor(() =>
      expect(screen.getByText('이용 규칙 화면')).toBeInTheDocument(),
    );
  });
  test('잠긴 이유를 화면이 설명한다', async () => {
    global.__me = me({
      isPasswordChangeRequired: true,
    });
    renderAt('/check');
    await waitFor(() =>
      expect(
        screen.getByText(/비밀번호가 학번 그대로입니다/),
      ).toBeInTheDocument(),
    );
  });
  test('서버가 판정을 안 내려주면 평소대로 동작한다', async () => {
    global.__me = me({});
    renderAt('/');
    await waitFor(() =>
      expect(screen.getByText('예약 현황 화면')).toBeInTheDocument(),
    );
  });
});
// 학번은 비밀이 아니다. 이메일이 등록된 계정은 학번만 아는 사람이 먼저 로그인해 비밀번호를 정하지 못하게,
// 등록된 이메일로 인증하는 재설정 화면만 연다. 서버도 이 계정의 초기 비밀번호 변경을 거절한다(USER-022).
describe('이메일이 등록된 계정의 첫 비밀번호 설정', () => {
  const withEmail = () =>
    me({
      isPasswordChangeRequired: true,
      username: '202100015',
      email: 'gildong@hufs.ac.kr',
    });
  test('현재 비밀번호를 묻는 변경 화면 대신 이메일 인증 화면으로 보낸다', async () => {
    global.__me = withEmail();
    renderAt('/password');
    await waitFor(() =>
      expect(screen.getByText(/이메일 인증 화면/)).toBeInTheDocument(),
    );
    expect(screen.queryByText('비밀번호 변경 화면')).toBeNull();
    expect(window.location.pathname).toBe('/email');
  });
  test('이메일 인증 화면에 학번을 채워 둔다', async () => {
    global.__me = withEmail();
    renderAt('/');
    await waitFor(() =>
      expect(
        screen.getByText('이메일 인증 화면 202100015'),
      ).toBeInTheDocument(),
    );
  });
  test('인증할 이메일을 일부만 보여 주고, 쓸 수 없을 때 갈 곳을 알린다', async () => {
    global.__me = withEmail();
    renderAt('/check');
    await waitFor(() =>
      expect(screen.getByText(/gi\*\*\*@hufs\.ac\.kr/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/gildong@hufs\.ac\.kr/)).toBeNull();
    expect(screen.getByText(/학부 사무실에 문의/)).toBeInTheDocument();
  });
  test('인증을 마치기 전에는 재설정 화면 주소로 들어와도 이메일 인증으로 보낸다', async () => {
    global.__me = withEmail();
    renderAt('/email/pwreset');
    await waitFor(() =>
      expect(screen.getByText(/이메일 인증 화면/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/비밀번호 재설정 화면/)).toBeNull();
  });
  test('인증을 마치면 재설정 화면이 열리고, 재설정 뒤 로그아웃하게 한다', async () => {
    global.__me = withEmail();
    setPasswordResetToken('t-1');
    renderAt('/email/pwreset');
    await waitFor(() =>
      expect(
        screen.getByText(/비밀번호 재설정 화면 재설정 뒤 로그아웃/),
      ).toBeInTheDocument(),
    );
  });
  test('잠긴 상태에서도 이용 규칙은 볼 수 있다', async () => {
    global.__me = withEmail();
    renderAt('/notice');
    await waitFor(() =>
      expect(screen.getByText('이용 규칙 화면')).toBeInTheDocument(),
    );
  });
  test('주소에 /login 을 입력해 들어와도 로그아웃시키지 않고 이메일 인증으로 보낸다', async () => {
    global.__me = withEmail();
    renderAt('/login');
    await waitFor(() =>
      expect(screen.getByText(/이메일 인증 화면/)).toBeInTheDocument(),
    );
    expect(window.location.pathname).toBe('/email');
  });
  test('이메일 칸이 빈 문자열이면 이메일이 없는 계정처럼 변경 화면을 쓴다', async () => {
    global.__me = me({
      isPasswordChangeRequired: true,
      email: ' ',
    });
    renderAt('/email');
    await waitFor(() =>
      expect(screen.getByText('비밀번호 변경 화면')).toBeInTheDocument(),
    );
  });
});
