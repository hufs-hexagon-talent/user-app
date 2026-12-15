import { vi } from 'vitest';
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import HomeScreenGuide, { HOME_SCREEN_GUIDE_SEEN_KEY } from './HomeScreenGuide';
import { UA, makeInstallEvent } from './homeScreenGuide.fixtures';
import {
  resetInstallPromptForTest,
  startInstallPromptCapture,
} from './installPrompt';

const setUserAgent = userAgent => {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
};

const renderAt = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <HomeScreenGuide />
    </MemoryRouter>,
  );

const sheet = () => screen.queryByRole('dialog');

// Node 26 은 자체 localStorage 전역을 두어 jsdom 의 것을 가린다. 어느 Node 에서든 같게 돌도록 메모리 저장소를 쓴다.
const memoryStorage = () => {
  let data = {};
  return {
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
    removeItem: key => {
      delete data[key];
    },
    clear: () => {
      data = {};
    },
  };
};

describe('HomeScreenGuide', () => {
  let eventTarget;

  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage(),
      configurable: true,
    });
    resetInstallPromptForTest();
    eventTarget = new EventTarget();
    startInstallPromptCapture(eventTarget);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.matchMedia;
  });

  test('컴퓨터에서는 띄우지 않는다', () => {
    setUserAgent(UA.macChrome);
    renderAt();
    expect(sheet()).not.toBeInTheDocument();
  });

  test('홈 화면 아이콘으로 연 화면에서는 띄우지 않는다', () => {
    setUserAgent(UA.androidChrome);
    window.matchMedia = query => ({
      matches: query === '(display-mode: standalone)',
    });
    renderAt();
    expect(sheet()).not.toBeInTheDocument();
  });

  test('이 브라우저에서 이미 본 학생에게는 띄우지 않는다', () => {
    setUserAgent(UA.androidChrome);
    window.localStorage.setItem(HOME_SCREEN_GUIDE_SEEN_KEY, '1');
    renderAt();
    expect(sheet()).not.toBeInTheDocument();
  });

  test('예약 화면이 아닌 곳에서는 띄우지 않는다', () => {
    setUserAgent(UA.androidChrome);
    renderAt('/otp');
    expect(sheet()).not.toBeInTheDocument();
  });

  test('Android Chrome 이 설치 창을 줄 수 없으면 메뉴 순서를 보이고, 확인을 누르면 다시 띄우지 않는다', () => {
    setUserAgent(UA.androidChrome);
    renderAt();

    expect(
      screen.getByRole('dialog', { name: '홈 화면에 추가' }),
    ).toHaveAccessibleDescription(
      '홈 화면 아이콘을 누르면 예약 화면이 바로 열립니다.',
    );
    expect(screen.getByText(/오른쪽 위/)).toBeInTheDocument();
    expect(screen.getByText('설치')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '확인' }));

    expect(sheet()).not.toBeInTheDocument();
    expect(window.localStorage.getItem(HOME_SCREEN_GUIDE_SEEN_KEY)).toBe('1');
  });

  test('Android Chrome 이 설치 창을 줄 수 있으면 버튼으로 설치 창을 띄운다', async () => {
    setUserAgent(UA.androidChrome);
    const event = makeInstallEvent('accepted');
    renderAt();

    // 이벤트는 시트가 뜬 뒤에 와도 버튼으로 바뀐다. 사라진 '확인' 대신 새 버튼이 초점을 받는다.
    act(() => {
      eventTarget.dispatchEvent(event);
    });
    const installButton = screen.getByRole('button', {
      name: '홈 화면에 추가',
    });
    expect(installButton).toHaveFocus();
    fireEvent.click(installButton);

    expect(event.prompt).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
    expect(window.localStorage.getItem(HOME_SCREEN_GUIDE_SEEN_KEY)).toBe('1');
  });

  test('설치 창에서 학생이 취소해도 시트를 닫고 다시 띄우지 않는다', async () => {
    setUserAgent(UA.androidChrome);
    act(() => {
      eventTarget.dispatchEvent(makeInstallEvent('dismissed'));
    });
    renderAt();

    fireEvent.click(screen.getByRole('button', { name: '홈 화면에 추가' }));

    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
    expect(window.localStorage.getItem(HOME_SCREEN_GUIDE_SEEN_KEY)).toBe('1');
  });

  test('삼성 인터넷은 현재 페이지 추가 메뉴 순서를 보인다', () => {
    setUserAgent(UA.samsung);
    renderAt();
    expect(screen.getByText('현재 페이지 추가')).toBeInTheDocument();
    expect(screen.getByText('메뉴 버튼')).toBeInTheDocument();
  });

  test('iOS 26 Safari 는 ⋯, 공유, 홈 화면에 추가 순서와 다시 로그인 안내를 보인다', () => {
    setUserAgent(UA.iPhoneSafari26);
    renderAt();
    const steps = screen.getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveTextContent('주소창 옆 더보기 버튼 를 누릅니다.');
    expect(steps[1]).toHaveTextContent('공유를 누릅니다.');
    expect(steps[2]).toHaveTextContent(
      '홈 화면에 추가를 누르고 추가를 누릅니다.',
    );
    expect(
      screen.getByText('홈 화면에서 처음 열 때 한 번 더 로그인합니다.'),
    ).toBeInTheDocument();
  });

  test('iOS 18 Safari 는 화면 아래 공유 버튼부터 시작한다', () => {
    setUserAgent(UA.iPhoneSafari18);
    renderAt();
    const steps = screen.getAllByRole('listitem');
    expect(steps).toHaveLength(2);
    expect(steps[0]).toHaveTextContent('화면 아래 공유 버튼 를 누릅니다.');
  });

  test('iPhone Chrome 은 주소창 오른쪽 공유 버튼부터 시작한다', () => {
    setUserAgent(UA.iPhoneChrome);
    renderAt();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent(
      '주소창 오른쪽 공유 버튼 를 누릅니다.',
    );
  });

  test('카카오톡 안에서는 Safari 로 열라고 안내하고 주소를 복사한다', async () => {
    setUserAgent(UA.iPhoneKakao);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderAt();

    expect(
      screen.getByRole('dialog', { name: 'Safari 에서 열어 주세요' }),
    ).toHaveAccessibleDescription(
      '카카오톡 안에서는 홈 화면에 추가할 수 없습니다. 주소를 복사해 Safari 에 붙여 넣은 뒤 다시 로그인해 주세요.',
    );

    fireEvent.click(screen.getByRole('button', { name: '주소 복사' }));

    expect(
      await screen.findByRole('button', { name: '복사했습니다' }),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/`);
    expect(window.localStorage.getItem(HOME_SCREEN_GUIDE_SEEN_KEY)).toBe('1');
    // 복사한 뒤에도 학생이 닫을 때까지 시트를 둔다.
    expect(sheet()).toBeInTheDocument();
    delete window.navigator.clipboard;
  });

  test('다른 앱 안의 Android 브라우저는 Chrome 으로 열라고 안내한다', () => {
    setUserAgent(UA.androidNaver);
    renderAt();
    expect(
      screen.getByRole('dialog', { name: 'Chrome 에서 열어 주세요' }),
    ).toHaveAccessibleDescription(/^이 앱 안에서는/);
  });

  test('Esc 로 닫아도 다시 띄우지 않는다', () => {
    setUserAgent(UA.iPhoneSafari26);
    renderAt();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sheet()).not.toBeInTheDocument();
    expect(window.localStorage.getItem(HOME_SCREEN_GUIDE_SEEN_KEY)).toBe('1');
  });

  test('시트가 열리면 첫 버튼에 초점이 간다', () => {
    setUserAgent(UA.iPhoneSafari26);
    renderAt();
    expect(screen.getByRole('button', { name: '확인' })).toHaveFocus();
  });
});
