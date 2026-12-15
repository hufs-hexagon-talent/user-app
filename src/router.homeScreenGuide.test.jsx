import { vi } from 'vitest';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RecoilRoot } from 'recoil';
import RouterComponent from './router';
import { authState } from './hooks/authState';

// 라우터가 홈 화면 추가 안내를 어느 계정과 어느 분기에서 붙이는지만 본다.
// 시트가 휴대폰인지 판정하는 부분은 HomeScreenGuide 테스트가 맡으므로 여기서는 고유 문구로 대체한다.
vi.mock('react-simple-snackbar', () => ({
  useSnackbar: () => [vi.fn(), vi.fn()],
}));
vi.mock('./api/user.api', () => ({
  useMe: () => global.__me,
  isAuthError: () => false,
}));
vi.mock('./components/homeScreenGuide/HomeScreenGuide', () => ({
  default: () => <div>홈 화면 추가 안내</div>,
}));
vi.mock('./pages/password/LoggedInPassword', () => ({
  default: () => <div>비밀번호 변경 화면</div>,
}));
vi.mock('./pages/rooms/room/RoomPage', () => ({
  default: () => <div>예약 현황 화면</div>,
}));
vi.mock('./pages/qrcheck/QrCheck', () => ({
  default: () => <div>출석 확인 화면</div>,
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

const renderAt = (path, isAuthenticated = true) => {
  window.history.pushState({}, '', path);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <RecoilRoot
      initializeState={snap => snap.set(authState, { isAuthenticated })}>
      <QueryClientProvider client={queryClient}>
        <RouterComponent />
      </QueryClientProvider>
    </RecoilRoot>,
  );
};

const me = data => ({
  data,
  status: 'success',
  error: null,
  refetch: vi.fn(),
});

describe('홈 화면 추가 안내를 붙이는 곳', () => {
  test('로그인한 학생에게는 붙인다', async () => {
    global.__me = me({ serviceRole: 'USER' });
    renderAt('/');
    await waitFor(() =>
      expect(screen.getByText('예약 현황 화면')).toBeInTheDocument(),
    );
    expect(screen.getByText('홈 화면 추가 안내')).toBeInTheDocument();
  });

  test('출석 키오스크 계정에는 붙이지 않는다', async () => {
    global.__me = me({ serviceRole: 'KIOSK' });
    renderAt('/qrcheck');
    await waitFor(() =>
      expect(screen.getByText('출석 확인 화면')).toBeInTheDocument(),
    );
    expect(screen.queryByText('홈 화면 추가 안내')).not.toBeInTheDocument();
  });

  test('비밀번호를 바꿔야 하는 동안에는 붙이지 않는다', async () => {
    global.__me = me({ serviceRole: 'USER', isPasswordChangeRequired: true });
    renderAt('/');
    await waitFor(() =>
      expect(screen.getByText('비밀번호 변경 화면')).toBeInTheDocument(),
    );
    expect(screen.queryByText('홈 화면 추가 안내')).not.toBeInTheDocument();
  });
});
