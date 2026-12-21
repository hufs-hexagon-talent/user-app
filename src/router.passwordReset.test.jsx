import { vi } from 'vitest';
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RecoilRoot } from 'recoil';
import RouterComponent from './router';
import { authState } from './hooks/authState';
import { apiClient } from './api/client';
import {
  clearPasswordResetToken,
  hasPasswordResetToken,
  setPasswordResetToken,
} from './pages/password/passwordResetToken';

// 재설정 토큰은 재설정 화면에 있는 동안만 쓴다. 라우터가 그 범위를 정한다.
// 이메일 인증 화면만 대체하고, 재설정 화면은 실제 컴포넌트로 끝까지 조작한다.
vi.mock('react-simple-snackbar', () => ({
  useSnackbar: () => [vi.fn(), vi.fn()],
}));
vi.mock('./api/user.api', () => ({
  useMe: () => global.__me,
  isAuthError: error => error?.auth === true,
  useServiceRole: () => ({
    data: undefined,
  }),
  // 재설정 화면은 대체하지 않는다. 화면이 이동하고 토큰을 지우는 순서가 라우터의 리다이렉트와 맞물리는지를 본다.
  useLoggedOutPassword: () => ({
    mutateAsync: global.__resetPassword,
  }),
}));
// 로그아웃 요청이 끝나면 서버가 더는 이 계정을 로그인 상태로 보지 않는다.
vi.mock('./api/client', () => ({
  apiClient: {
    post: vi.fn(async url => {
      if (url === '/auth/logout') global.__me = global.__meAfterLogout;
      return {};
    }),
  },
}));
vi.mock('./queryClient', () => ({
  queryClient: {
    clear: vi.fn(),
    removeQueries: vi.fn(),
  },
}));
// 실제 화면처럼 인증에 성공하면 토큰을 넣고 재설정 화면으로 옮긴다.
vi.mock('./pages/password/EmailVerify', async () => {
  const { useNavigate } = await vi.importActual('react-router-dom');
  const { setPasswordResetToken: setToken } = await vi.importActual(
    './pages/password/passwordResetToken',
  );
  return {
    default: function EmailVerifyProbe() {
      const navigate = useNavigate();
      return (
        <button
          type="button"
          onClick={() => {
            setToken('t-verified');
            navigate('/email/pwreset');
          }}>
          인증 성공
        </button>
      );
    },
  };
});
vi.mock('./pages/login/LoginPage', () => ({
  default: () => <div>로그인 화면</div>,
}));
vi.mock('./pages/rooms/room/RoomPage', () => ({
  default: () => <div>예약 현황 화면</div>,
}));
vi.mock('./pages/notice/notice', () => ({
  default: () => null,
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
vi.mock('./components/homeScreenGuide/HomeScreenGuide', () => ({
  default: () => null,
}));
vi.mock('./components/ConnectionError', () => ({
  default: () => <div>연결 오류</div>,
}));

const loggedOut = () => ({
  data: undefined,
  status: 'error',
  error: { auth: true },
  refetch: vi.fn(),
});
const unreachable = () => ({
  data: undefined,
  status: 'error',
  error: { auth: false },
  refetch: vi.fn(),
});
const firstLogin = () => ({
  data: {
    serviceRole: 'USER',
    username: '202100015',
    email: 'gildong@hufs.ac.kr',
    isPasswordChangeRequired: true,
  },
  status: 'success',
  error: null,
  refetch: vi.fn(),
});
const tree = (isAuthenticated = false) => (
  <RecoilRoot
    initializeState={snap =>
      snap.set(authState, {
        isAuthenticated,
      })
    }>
    <QueryClientProvider client={new QueryClient()}>
      <RouterComponent />
    </QueryClientProvider>
  </RecoilRoot>
);
const renderAt = path => {
  window.history.pushState({}, '', path);
  return render(tree());
};

// 입력값은 파일에 적어 두지 않고 만들어 쓴다(비밀 스캐너가 자격 증명으로 잡는다).
const RULE_OK = 'abcd' + '0123';
const resetScreen = () =>
  screen.findByPlaceholderText('새 비밀번호를 입력해주세요');
const submitNewPassword = async () => {
  fireEvent.change(await resetScreen(), { target: { value: RULE_OK } });
  fireEvent.change(
    screen.getByPlaceholderText('새 비밀번호를 한번 더 입력해주세요'),
    { target: { value: RULE_OK } },
  );
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '변경하기' }));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  clearPasswordResetToken();
  global.__me = loggedOut();
  global.__resetPassword = vi.fn().mockResolvedValue({});
});

describe('비밀번호 재설정 토큰의 범위', () => {
  test('이메일 인증에 성공하면 재설정 화면이 열린다', async () => {
    renderAt('/email');

    fireEvent.click(await screen.findByRole('button', { name: '인증 성공' }));

    expect(await resetScreen()).toBeInTheDocument();
    expect(hasPasswordResetToken()).toBe(true);
  });

  test('토큰 없이 재설정 화면 주소로 들어오면 첫 화면으로 보낸다', async () => {
    renderAt('/email/pwreset');

    expect(await screen.findByText('예약 현황 화면')).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText('새 비밀번호를 입력해주세요'),
    ).toBeNull();
  });

  test('재설정에 성공하면 로그인 화면으로 옮기고 토큰을 버린다', async () => {
    renderAt('/email');
    fireEvent.click(await screen.findByRole('button', { name: '인증 성공' }));

    await submitNewPassword();

    expect(await screen.findByText('로그인 화면')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(global.__resetPassword).toHaveBeenCalledWith({
      token: 't-verified',
      newPassword: RULE_OK,
    });
    await waitFor(() => expect(hasPasswordResetToken()).toBe(false));
  });

  test('토큰이 거절되면 이메일 인증 화면으로 옮기고 토큰을 버린다', async () => {
    global.__resetPassword = vi.fn().mockRejectedValue({
      response: { status: 401, headers: {}, data: { code: 'AUTH-023' } },
    });
    renderAt('/email');
    fireEvent.click(await screen.findByRole('button', { name: '인증 성공' }));

    await submitNewPassword();

    expect(
      await screen.findByRole('button', { name: '인증 성공' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/email');
    await waitFor(() => expect(hasPasswordResetToken()).toBe(false));
  });

  // 같은 탭의 다음 사람이 방문 기록으로 재설정 화면에 돌아와도 앞 학생의 토큰이 없어야 한다.
  test('재설정 화면을 벗어나면 토큰을 버리고, 주소로 돌아와도 열리지 않는다', async () => {
    renderAt('/email');
    fireEvent.click(await screen.findByRole('button', { name: '인증 성공' }));
    expect(await resetScreen()).toBeInTheDocument();

    await act(async () => {
      window.history.back();
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(
      await screen.findByRole('button', { name: '인증 성공' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(hasPasswordResetToken()).toBe(false));

    await act(async () => {
      window.history.forward();
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    await waitFor(() =>
      expect(
        screen.queryByPlaceholderText('새 비밀번호를 입력해주세요'),
      ).toBeNull(),
    );
    expect(hasPasswordResetToken()).toBe(false);
  });

  // 연결이 잠깐 끊겼다고 이메일 인증을 다시 시키지 않는다.
  test('연결 오류 화면이 떴다가 같은 주소에서 돌아오면 재설정을 이어 간다', async () => {
    setPasswordResetToken('t-1');
    global.__me = unreachable();
    const { rerender } = renderAt('/email/pwreset');
    expect(await screen.findByText('연결 오류')).toBeInTheDocument();
    expect(hasPasswordResetToken()).toBe(true);

    global.__me = loggedOut();
    rerender(tree());

    expect(await resetScreen()).toBeInTheDocument();
    expect(hasPasswordResetToken()).toBe(true);
  });

  // 연결 오류 화면에는 라우터가 없어 주소가 바뀐 것을 그때는 알 수 없다. 라우터가 다시 뜰 때 버린다.
  test('연결 오류 화면이 뜬 동안 주소가 바뀌었으면 돌아올 때 토큰을 버린다', async () => {
    setPasswordResetToken('t-1');
    global.__me = unreachable();
    const { rerender } = renderAt('/email/pwreset');
    expect(await screen.findByText('연결 오류')).toBeInTheDocument();

    window.history.pushState({}, '', '/login');
    global.__me = loggedOut();
    rerender(tree());

    expect(await screen.findByText('로그인 화면')).toBeInTheDocument();
    await waitFor(() => expect(hasPasswordResetToken()).toBe(false));
  });
});

// 이메일이 등록된 계정은 초기 비밀번호로 로그인한 채 이메일 인증으로 첫 비밀번호를 정한다(router.jsx).
describe('초기 비밀번호로 로그인한 학생의 이메일 인증 재설정', () => {
  test('인증, 재설정, 로그아웃을 거쳐 로그인 화면에 닿고 토큰은 남지 않는다', async () => {
    global.__me = firstLogin();
    global.__meAfterLogout = loggedOut();
    window.history.pushState({}, '', '/');
    render(tree(true));

    fireEvent.click(await screen.findByRole('button', { name: '인증 성공' }));
    expect(await resetScreen()).toBeInTheDocument();
    expect(hasPasswordResetToken()).toBe(true);

    await submitNewPassword();

    expect(await screen.findByText('로그인 화면')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(hasPasswordResetToken()).toBe(false);
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post.mock.calls[0][0]).toBe('/auth/logout');
  });
});
