import { detectHomeScreenEnv, readHomeScreenEnv } from './homeScreenEnv';
import { UA } from './homeScreenGuide.fixtures';

describe('detectHomeScreenEnv', () => {
  test('홈 화면 아이콘으로 연 화면은 브라우저와 관계없이 standalone 이다', () => {
    expect(
      detectHomeScreenEnv({ userAgent: UA.iPhoneSafari26, standalone: true }),
    ).toEqual({ kind: 'standalone' });
  });

  test.each([
    ['Mac Chrome', UA.macChrome],
    ['Windows Edge', UA.windowsEdge],
  ])('%s 는 컴퓨터로 본다', (_, userAgent) => {
    expect(detectHomeScreenEnv({ userAgent }).kind).toBe('desktop');
  });

  test('iOS 26 Safari 는 공유 버튼이 ⋯ 메뉴 안에 있다', () => {
    expect(detectHomeScreenEnv({ userAgent: UA.iPhoneSafari26 })).toEqual({
      kind: 'ios-safari',
      os: 'ios',
      isIPad: false,
      shareInMoreMenu: true,
    });
  });

  test('iOS 18 Safari 는 공유 버튼이 툴바에 있다', () => {
    expect(
      detectHomeScreenEnv({ userAgent: UA.iPhoneSafari18 }).shareInMoreMenu,
    ).toBe(false);
  });

  test('Mac 처럼 보내는 iPad 는 터치가 되면 iPad Safari 로 본다', () => {
    expect(
      detectHomeScreenEnv({ userAgent: UA.iPadDesktopMode, maxTouchPoints: 5 }),
    ).toMatchObject({ kind: 'ios-safari', isIPad: true });
    expect(
      detectHomeScreenEnv({ userAgent: UA.iPadDesktopMode, maxTouchPoints: 0 })
        .kind,
    ).toBe('desktop');
  });

  test('iPhone 의 Chrome 과 그 밖의 브라우저를 가른다', () => {
    expect(detectHomeScreenEnv({ userAgent: UA.iPhoneChrome }).kind).toBe(
      'ios-chrome',
    );
    expect(detectHomeScreenEnv({ userAgent: UA.iPhoneFirefox }).kind).toBe(
      'ios-other',
    );
  });

  test('Android 의 Chrome, 삼성 인터넷, 그 밖의 브라우저를 가른다', () => {
    expect(detectHomeScreenEnv({ userAgent: UA.androidChrome })).toEqual({
      kind: 'android-chrome',
      os: 'android',
    });
    expect(detectHomeScreenEnv({ userAgent: UA.samsung }).kind).toBe('samsung');
    expect(detectHomeScreenEnv({ userAgent: UA.androidEdge }).kind).toBe(
      'android-other',
    );
  });

  test('카카오톡 안의 브라우저는 앱 이름을 함께 돌려준다', () => {
    expect(detectHomeScreenEnv({ userAgent: UA.iPhoneKakao })).toEqual({
      kind: 'in-app',
      os: 'ios',
      appName: '카카오톡',
    });
    expect(detectHomeScreenEnv({ userAgent: UA.androidKakao })).toEqual({
      kind: 'in-app',
      os: 'android',
      appName: '카카오톡',
    });
  });

  test('카카오톡이 아닌 앱 안의 브라우저는 앱 이름 없이 in-app 이다', () => {
    expect(detectHomeScreenEnv({ userAgent: UA.androidNaver })).toEqual({
      kind: 'in-app',
      os: 'android',
      appName: null,
    });
    expect(detectHomeScreenEnv({ userAgent: UA.androidWebView }).kind).toBe(
      'in-app',
    );
  });
});

describe('readHomeScreenEnv', () => {
  test('matchMedia 가 없는 환경에서도 navigator 값으로 판정한다', () => {
    const win = { navigator: { userAgent: UA.androidChrome } };
    expect(readHomeScreenEnv(win).kind).toBe('android-chrome');
  });

  test('display-mode 가 standalone 이면 standalone 이다', () => {
    const win = {
      navigator: { userAgent: UA.androidChrome },
      matchMedia: query => ({
        matches: query === '(display-mode: standalone)',
      }),
    };
    expect(readHomeScreenEnv(win).kind).toBe('standalone');
  });

  test('iOS 는 navigator.standalone 으로 홈 화면 아이콘 실행을 알린다', () => {
    const win = {
      navigator: { userAgent: UA.iPhoneSafari26, standalone: true },
      matchMedia: () => ({ matches: false }),
    };
    expect(readHomeScreenEnv(win).kind).toBe('standalone');
  });
});
