import { vi } from 'vitest';
const { date } = vi.hoisted(() => ({ date: { value: null } }));
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RecoilRoot } from 'recoil';
import RouterComponent from '../../router';
import { authState } from '../../hooks/authState';
import { buildSections, countPending, SUMMARY } from './privacyPolicyContent';

// 시행일이 없는 상태와 있는 상태를 모두 보려고 상수만 목으로 바꾼다.
vi.mock('./effectiveDate', () => ({
  get EFFECTIVE_DATE() {
    return date.value;
  },
}));
vi.mock('react-simple-snackbar', () => ({
  useSnackbar: () => [vi.fn(), vi.fn()],
}));
vi.mock('../../api/user.api', () => ({
  useMe: () => global.__me,
  isAuthError: () => true,
}));
vi.mock('../../components/navbar/NavigationBar', () => ({
  default: () => null,
}));
vi.mock('../../components/SessionExpiryWatcher', () => ({
  default: () => null,
}));
vi.mock('../../components/homeScreenGuide/HomeScreenGuide', () => ({
  default: () => null,
}));
vi.mock('../rooms/room/RoomPage', () => ({
  default: () => <div>ROOM_MOUNTED</div>,
}));

const account = data => ({
  data: { isPasswordChangeRequired: false, ...data },
  status: 'success',
  error: null,
  refetch: vi.fn(),
});
const loggedOut = () => ({
  data: undefined,
  status: 'error',
  error: { auth: true },
  refetch: vi.fn(),
});

const renderAt = (path, me) => {
  global.__me = me;
  window.history.pushState({}, '', path);
  return render(
    <RecoilRoot
      initializeState={snap =>
        snap.set(authState, { isAuthenticated: me.data !== undefined })
      }>
      <QueryClientProvider client={new QueryClient()}>
        <RouterComponent />
      </QueryClientProvider>
    </RecoilRoot>,
  );
};

const pageTitle = () =>
  screen.findByRole('heading', { level: 1, name: '개인정보 처리방침' });
const policyLink = () =>
  screen.queryByRole('button', { name: '개인정보 처리방침' });

beforeEach(() => {
  date.value = null;
});

describe('/privacy 라우트', () => {
  it.each([
    ['비로그인', loggedOut()],
    ['일반 학생', account({ serviceRole: 'USER' })],
    ['이용이 제한된 학생', account({ serviceRole: 'BLOCKED' })],
    ['관리자', account({ serviceRole: 'ADMIN' })],
    ['키오스크', account({ serviceRole: 'KIOSK' })],
    [
      '비밀번호 변경이 강제된 계정',
      account({ serviceRole: 'USER', isPasswordChangeRequired: true }),
    ],
    [
      '이메일 인증이 필요한 계정',
      account({
        serviceRole: 'USER',
        isPasswordChangeRequired: true,
        email: 'gildong@hufs.ac.kr',
      }),
    ],
  ])('%s 에서 열린다', async (_label, me) => {
    renderAt('/privacy', me);
    expect(await pageTitle()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/privacy');
  });
});

describe('시행일이 없는 동안', () => {
  it('화면에 초안 줄이 있고 푸터에는 링크가 없다', async () => {
    renderAt('/privacy', loggedOut());
    await pageTitle();
    expect(screen.getByText('시행 전 초안입니다.')).toBeInTheDocument();
    expect(policyLink()).toBeNull();
    expect(
      screen.getByRole('button', { name: '이용 규칙' }),
    ).toBeInTheDocument();
  });

  it('미확정 값은 모두 확인 중으로 보이고 검토 표시는 남지 않는다', async () => {
    const { container } = renderAt('/privacy', loggedOut());
    await pageTitle();
    const page = container.querySelector('.privacy').textContent;
    expect(page.split('확인 중').length - 1).toBe(
      countPending([SUMMARY, buildSections(null)]),
    );
    expect(page).not.toMatch(/[[\]`]/);
    expect(page).not.toContain('확인 필요');
    expect(page).not.toContain('게시 전');
  });

  it('절은 접혀 있고 누르면 펼쳐진다', async () => {
    renderAt('/privacy', loggedOut());
    await pageTitle();
    const trigger = screen.getByRole('button', {
      name: '2. 처리하는 개인정보의 항목과 법적 근거',
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('시행일이 있으면', () => {
  beforeEach(() => {
    date.value = '2027-03-02';
  });

  it('푸터의 링크가 이용 규칙 앞에 더 굵게 나온다', async () => {
    renderAt('/', loggedOut());
    await screen.findByText('ROOM_MOUNTED');
    const policy = policyLink();
    const notice = screen.getByRole('button', { name: '이용 규칙' });
    expect(
      policy.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(policy).toHaveClass('font-extrabold');
    expect(notice).toHaveClass('font-semibold');
  });

  it('푸터 링크를 누르면 /privacy 로 가고 초안 줄이 없다', async () => {
    renderAt('/', account({ serviceRole: 'KIOSK' }));
    await screen.findByText('ROOM_MOUNTED');
    fireEvent.click(policyLink());
    await pageTitle();
    await waitFor(() => expect(window.location.pathname).toBe('/privacy'));
    expect(screen.queryByText('시행 전 초안입니다.')).toBeNull();
    expect(screen.getByText('시행일 2027년 3월 2일')).toBeInTheDocument();
    expect(
      screen.getByText(/이 개인정보 처리방침은 2027-03-02부터 적용합니다/),
    ).toBeInTheDocument();
  });
});
