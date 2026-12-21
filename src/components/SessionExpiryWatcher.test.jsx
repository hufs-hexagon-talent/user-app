import { vi } from 'vitest';
const { mockNavigate, mockOpenSnackbar, authListeners } = vi.hoisted(() => {
  const mockNavigate = vi.fn();
  const mockOpenSnackbar = vi.fn();
  // 다른 탭이 보낸 신호를 테스트가 직접 넣는다.
  const authListeners = new Set();
  return {
    mockNavigate,
    mockOpenSnackbar,
    authListeners,
  };
});
import React from 'react';
import { act, render } from '@testing-library/react';
import { RecoilRoot, useRecoilValue } from 'recoil';
import SessionExpiryWatcher from './SessionExpiryWatcher';
import { authState } from '../hooks/authState';
import { currentAuthEpoch } from '../api/authEpoch';
import { handleSessionExpired } from '../api/session';
import { fetchMe } from '../api/user.api';
import { broadcastAuth } from '../hooks/authSync';
import { INQUIRY_DRAFT_KEY } from '../pages/inquiry/inquiryDraft';
import { queryClient } from '../queryClient';
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));
vi.mock('react-simple-snackbar', () => ({
  useSnackbar: () => [mockOpenSnackbar, vi.fn()],
}));
vi.mock('../queryClient', () => ({
  queryClient: {
    clear: vi.fn(),
    getQueryData: vi.fn(),
  },
}));
// 계정 확인 요청이 밖으로 나가지 않게 한다.
vi.mock('../api/user.api', () => ({
  fetchMe: vi.fn(),
}));
vi.mock('../hooks/authSync', async importOriginal => ({
  ...(await importOriginal()),
  broadcastAuth: vi.fn(),
  onAuthBroadcast: listener => {
    authListeners.add(listener);
    return () => authListeners.delete(listener);
  },
}));

// 로그인 상태를 화면에 드러내, 이동이 상태 반영 뒤에 일어나는지 확인한다.
const Probe = () => {
  const auth = useRecoilValue(authState);
  return <div>{auth.isAuthenticated ? '로그인' : '비로그인'}</div>;
};
const renderWatcher = ({ loggedIn }) =>
  render(
    <RecoilRoot
      initializeState={snap =>
        snap.set(authState, {
          isAuthenticated: loggedIn,
        })
      }>
      <SessionExpiryWatcher />
      <Probe />
    </RecoilRoot>,
  );
const writeDraft = () =>
  sessionStorage.setItem(
    INQUIRY_DRAFT_KEY,
    JSON.stringify({
      savedAt: Date.now(),
      category: 'ETC',
      content: '앞 사람',
    }),
  );
const fromOtherTab = async type => {
  await act(async () => {
    authListeners.forEach(listener => listener(type));
  });
};
// 계정 확인처럼 기다리는 처리가 끝날 때까지 흘려보낸다.
const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
beforeEach(() => {
  mockNavigate.mockClear();
  mockOpenSnackbar.mockClear();
  sessionStorage.clear();
});
describe('세션 만료 처리', () => {
  test('만료를 알리면 안내를 띄우고 로그인 화면으로 보낸다', async () => {
    const { getByText } = renderWatcher({
      loggedIn: true,
    });
    await act(async () => {
      handleSessionExpired();
    });
    expect(mockOpenSnackbar).toHaveBeenCalledWith(
      '로그인이 만료되었습니다. 다시 로그인해 주세요.',
      4000,
    );
    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      replace: true,
    });
    // 이동 시점에는 로그인 상태가 이미 내려가 있어야 한다.
    // 아직 로그인으로 남아 있으면 라우터에 /login 라우트가 없어 * 가 / 로 덮어쓴다.
    expect(getByText('비로그인')).toBeInTheDocument();
  });
  test('로그인한 적 없는 상태의 만료 알림은 무시한다', async () => {
    renderWatcher({
      loggedIn: false,
    });
    await act(async () => {
      handleSessionExpired();
    });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockOpenSnackbar).not.toHaveBeenCalled();
  });
  test('동시에 여러 번 알려도 한 번만 처리한다', async () => {
    renderWatcher({
      loggedIn: true,
    });
    await act(async () => {
      handleSessionExpired();
      handleSessionExpired();
      handleSessionExpired();
    });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenSnackbar).toHaveBeenCalledTimes(1);
  });
});

// 공용 PC 에서 한 탭으로 로그아웃해도 다른 탭이 앞 계정의 화면을 들고 있으면 안 된다.
describe('다른 탭의 로그인 상태 변화', () => {
  test('만료되면 문의 초안을 지우고 다른 탭에 알린다', async () => {
    writeDraft();
    renderWatcher({
      loggedIn: true,
    });
    await act(async () => {
      handleSessionExpired();
    });
    expect(broadcastAuth).toHaveBeenCalledWith('expired');
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
  });
  test('다른 탭에서 로그아웃하면 이 탭도 데이터를 비우고 로그인 화면으로 보낸다', async () => {
    writeDraft();
    const { getByText } = renderWatcher({
      loggedIn: true,
    });
    const epoch = currentAuthEpoch();
    await fromOtherTab('logout');
    expect(queryClient.clear).toHaveBeenCalled();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      replace: true,
    });
    expect(getByText('비로그인')).toBeInTheDocument();
    // 이 탭이 보내 둔 요청은 다음 계정의 쿠키로 다시 나가지 않는다.
    expect(currentAuthEpoch()).toBe(epoch + 1);
    // 이 탭은 다시 알리지 않고, 만료 안내도 띄우지 않는다.
    expect(broadcastAuth).not.toHaveBeenCalled();
    expect(mockOpenSnackbar).not.toHaveBeenCalled();
  });
  test('다른 탭의 세션 만료도 같게 처리한다', async () => {
    renderWatcher({
      loggedIn: true,
    });
    await fromOtherTab('expired');
    expect(queryClient.clear).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      replace: true,
    });
  });
  test('같은 계정이 다른 탭에서 다시 로그인하면 이 탭은 그대로 둔다', async () => {
    queryClient.getQueryData.mockReturnValue({ userId: 7 });
    fetchMe.mockResolvedValue({ userId: 7 });
    writeDraft();
    const { getByText } = renderWatcher({
      loggedIn: true,
    });
    const epoch = currentAuthEpoch();
    await fromOtherTab('login');
    await settle();
    expect(fetchMe).toHaveBeenCalledTimes(1);
    // 같은 계정이므로 진행 중인 요청의 재전송도 막지 않는다.
    expect(currentAuthEpoch()).toBe(epoch);
    expect(queryClient.clear).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).not.toBeNull();
    expect(getByText('로그인')).toBeInTheDocument();
  });
  test('다른 계정이 다른 탭에서 로그인하면 이 탭의 앞 계정 데이터를 내린다', async () => {
    queryClient.getQueryData.mockReturnValue({ userId: 7 });
    fetchMe.mockResolvedValue({ userId: 8 });
    writeDraft();
    renderWatcher({
      loggedIn: true,
    });
    const epoch = currentAuthEpoch();
    await fromOtherTab('login');
    await settle();
    expect(currentAuthEpoch()).toBe(epoch + 1);
    expect(queryClient.clear).toHaveBeenCalled();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      replace: true,
    });
  });
  test('지금 계정을 확인하지 못하면 이 탭의 데이터를 내린다', async () => {
    queryClient.getQueryData.mockReturnValue({ userId: 7 });
    fetchMe.mockRejectedValue(new Error('Network Error'));
    renderWatcher({
      loggedIn: true,
    });
    await fromOtherTab('login');
    await settle();
    expect(queryClient.clear).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      replace: true,
    });
  });
  test('로그아웃 상태의 탭은 다른 탭의 로그인을 확인하지 않는다', async () => {
    renderWatcher({
      loggedIn: false,
    });
    await fromOtherTab('login');
    await settle();
    expect(fetchMe).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
