import { vi } from 'vitest';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RecoilRoot } from 'recoil';
import RouterComponent from './router';
import { authState } from './hooks/authState';
import { TAB_ACCOUNT_KEY } from './hooks/authSync';
import { INQUIRY_DRAFT_KEY } from './pages/inquiry/inquiryDraft';
import { queryClient as appQueryClient } from './queryClient';

// 다른 탭에서 계정이 바뀐 뒤 이 탭을 새로 열 때(부팅 복원), 앞 계정의 문의 초안이
// 다음 계정의 접수 폼에 들어가지 않는지 본다. 목킹 규약은 router.inquiryRoute.test.jsx 를 따른다.
vi.mock('react-simple-snackbar', () => ({
  useSnackbar: () => [vi.fn(), vi.fn()],
}));
vi.mock('./api/user.api', () => ({
  useMe: () => global.__me,
  isAuthError: () => false,
  useServiceRole: () => ({
    data: global.__me?.data?.serviceRole,
  }),
}));
vi.mock('./queryClient', () => ({
  queryClient: {
    clear: vi.fn(),
    removeQueries: vi.fn(),
  },
}));
// 실제 접수 폼처럼 첫 렌더에 한 번만, 지금 계정의 초안을 읽어 보여 준다.
vi.mock('./pages/inquiry/InquiryForm', async () => {
  const { useState } = await vi.importActual('react');
  const { loadInquiryDraft } = await vi.importActual(
    './pages/inquiry/inquiryDraft',
  );
  return {
    default: function InquiryFormProbe() {
      const [draft] = useState(() =>
        loadInquiryDraft(String(global.__me.data.userId)),
      );
      return <div>{draft ? `초안: ${draft.content}` : '초안 없음'}</div>;
    },
  };
});
vi.mock('./pages/inquiry/MyInquiries', () => ({
  default: () => null,
}));
vi.mock('./pages/inquiry/InquiryDetail', () => ({
  default: () => null,
}));
vi.mock('./pages/rooms/room/RoomPage', () => ({
  default: () => <div>예약 현황 화면</div>,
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

// 새로고침 직후처럼 화면 상태는 비로그인에서 시작한다.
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
          isAuthenticated: false,
        })
      }>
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
const writeDraft = owner =>
  sessionStorage.setItem(
    INQUIRY_DRAFT_KEY,
    JSON.stringify({
      owner,
      savedAt: Date.now(),
      category: 'ETC',
      content: '앞 사람이 쓰던 글',
    }),
  );

beforeEach(() => {
  sessionStorage.clear();
});

describe('부팅 복원의 탭 계정 확인', () => {
  test('다른 계정으로 복원되면 접수 폼이 읽기 전에 앞 계정의 초안과 캐시를 지운다', async () => {
    sessionStorage.setItem(TAB_ACCOUNT_KEY, '7');
    writeDraft('7');
    global.__me = me({ userId: 8, serviceRole: 'USER' });

    renderAt('/inquiry/new');

    await waitFor(() =>
      expect(screen.getByText('초안 없음')).toBeInTheDocument(),
    );
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
    expect(sessionStorage.getItem(TAB_ACCOUNT_KEY)).toBe('8');
    // 방금 복원한 me 는 남기고 나머지를 지운다.
    expect(appQueryClient.removeQueries).toHaveBeenCalledTimes(1);
    const { predicate } = appQueryClient.removeQueries.mock.calls[0][0];
    expect(predicate({ queryKey: ['me'] })).toBe(false);
    expect(predicate({ queryKey: ['inquiries', 'me'] })).toBe(true);
  });

  // 큰 사진을 줄이다 탭이 다시 열린 경우. 초안이 살아남아야 하는 본래 용도다.
  test('같은 계정으로 복원되면 초안을 그대로 쓴다', async () => {
    sessionStorage.setItem(TAB_ACCOUNT_KEY, '8');
    writeDraft('8');
    global.__me = me({ userId: 8, serviceRole: 'USER' });

    renderAt('/inquiry/new');

    await waitFor(() =>
      expect(screen.getByText('초안: 앞 사람이 쓰던 글')).toBeInTheDocument(),
    );
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).not.toBeNull();
    expect(appQueryClient.removeQueries).not.toHaveBeenCalled();
  });

  // 초안에 적힌 계정이 지금 계정과 같아도, 이 탭이 어느 계정의 것이었는지 모르면 지운다.
  test('누구 것인지 모르는 초안은 지우고 이 계정을 적는다', async () => {
    writeDraft('8');
    global.__me = me({ userId: 8, serviceRole: 'USER' });

    renderAt('/inquiry/new');

    await waitFor(() =>
      expect(screen.getByText('초안 없음')).toBeInTheDocument(),
    );
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
    expect(sessionStorage.getItem(TAB_ACCOUNT_KEY)).toBe('8');
    expect(appQueryClient.removeQueries).not.toHaveBeenCalled();
  });
});
