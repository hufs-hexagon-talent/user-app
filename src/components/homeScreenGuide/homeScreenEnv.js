// 학생이 지금 어떤 브라우저로 학생 웹을 열었는지 판정한다. 홈 화면 추가 안내 시트가 이 값으로 보일 내용을 고른다.
//
// kind 값
//   standalone       이미 홈 화면 아이콘으로 열었다. 안내하지 않는다.
//   desktop          컴퓨터다. 안내하지 않는다.
//   in-app           카카오톡처럼 다른 앱 안의 브라우저다. 홈 화면에 추가할 수 없어 Safari 나 Chrome 으로 열라고 안내한다.
//   ios-safari, ios-chrome, ios-other
//   android-chrome, samsung, android-other
//
// iOS 26 의 Safari 는 User-Agent 의 OS 버전을 18 대로 고정하고 Version/ 뒤에만 26 을 적는다.
// 그래서 Safari 의 메뉴 모양(공유 버튼이 ⋯ 뒤로 들어감)은 Version/ 값으로 가른다.

const IN_APP_PATTERNS = [
  { pattern: /KAKAOTALK/i, name: '카카오톡' },
  { pattern: /NAVER\(inapp/i, name: null },
  { pattern: /Instagram/i, name: null },
  { pattern: /FBAN|FBAV/i, name: null },
  { pattern: /\bLine\//i, name: null },
  { pattern: /DaumApps/i, name: null },
  { pattern: /everytimeApp/i, name: null },
];

const isStandaloneDisplay = win => {
  if (win.navigator?.standalone === true) return true;
  if (typeof win.matchMedia !== 'function') return false;
  return (
    win.matchMedia('(display-mode: standalone)').matches ||
    win.matchMedia('(display-mode: fullscreen)').matches
  );
};

export const detectHomeScreenEnv = ({
  userAgent = '',
  maxTouchPoints = 0,
  standalone = false,
} = {}) => {
  if (standalone) return { kind: 'standalone' };

  const isAndroid = /Android/i.test(userAgent);
  const isIPhone = /iPhone|iPod/i.test(userAgent);
  // iPadOS 의 Safari 는 기본으로 Mac 처럼 User-Agent 를 보낸다. 터치가 되면 iPad 로 본다.
  const isIPad =
    /iPad/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  const isIOS = isIPhone || isIPad;
  const os = isIOS ? 'ios' : isAndroid ? 'android' : null;

  if (!os) return { kind: 'desktop' };

  const inApp = IN_APP_PATTERNS.find(({ pattern }) => pattern.test(userAgent));
  // Android 앱 안의 WebView 는 '; wv)' 를 붙인다.
  if (inApp || (isAndroid && /;\s*wv\)/.test(userAgent))) {
    return { kind: 'in-app', os, appName: inApp?.name ?? null };
  }

  if (isIOS) {
    if (/CriOS/i.test(userAgent)) return { kind: 'ios-chrome', os, isIPad };
    if (/FxiOS|EdgiOS|OPiOS|Whale/i.test(userAgent)) {
      return { kind: 'ios-other', os, isIPad };
    }
    const version = Number(userAgent.match(/Version\/(\d+)/)?.[1] ?? 0);
    return {
      kind: 'ios-safari',
      os,
      isIPad,
      shareInMoreMenu: version >= 26,
    };
  }

  if (/SamsungBrowser/i.test(userAgent)) return { kind: 'samsung', os };
  if (/Firefox|EdgA|OPR|Whale|YaBrowser|UCBrowser/i.test(userAgent)) {
    return { kind: 'android-other', os };
  }
  if (/Chrome\//i.test(userAgent)) return { kind: 'android-chrome', os };
  return { kind: 'android-other', os };
};

export const readHomeScreenEnv = (win = window) =>
  detectHomeScreenEnv({
    userAgent: win.navigator?.userAgent ?? '',
    maxTouchPoints: win.navigator?.maxTouchPoints ?? 0,
    standalone: isStandaloneDisplay(win),
  });
