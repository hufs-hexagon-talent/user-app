import {
  promptInstall,
  resetInstallPromptForTest,
  startInstallPromptCapture,
} from './installPrompt';
import { makeInstallEvent } from './homeScreenGuide.fixtures';

describe('installPrompt', () => {
  let win;

  beforeEach(() => {
    resetInstallPromptForTest();
    win = new EventTarget();
    startInstallPromptCapture(win);
  });

  test('이벤트가 오기 전에는 설치 창을 띄울 수 없다', async () => {
    await expect(promptInstall()).resolves.toBe('unavailable');
  });

  test('브라우저의 설치 안내를 막고 이벤트를 붙잡아 둔다', async () => {
    const event = makeInstallEvent('accepted');
    win.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    await expect(promptInstall()).resolves.toBe('accepted');
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });

  test('한 이벤트로는 설치 창을 한 번만 띄운다', async () => {
    win.dispatchEvent(makeInstallEvent('dismissed'));

    await expect(promptInstall()).resolves.toBe('dismissed');
    await expect(promptInstall()).resolves.toBe('unavailable');
  });

  test('설치가 끝나면 붙잡아 둔 이벤트를 버린다', async () => {
    win.dispatchEvent(makeInstallEvent());
    win.dispatchEvent(new Event('appinstalled'));

    await expect(promptInstall()).resolves.toBe('unavailable');
  });
});
