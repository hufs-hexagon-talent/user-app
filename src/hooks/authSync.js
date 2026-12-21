// 쿠키는 브라우저의 탭이 함께 쓰지만 조회 캐시는 탭의 메모리에, 문의 초안은 탭의 sessionStorage 에 따로 있다.
// 공용 PC 에서 한 탭으로 로그아웃해도 다른 탭은 앞 계정의 이름·학번·예약·문의를 계속 보여 줬다.
// 그래서 탭끼리 로그인·로그아웃·세션 만료를 알리고, 탭이 어느 계정의 데이터를 들고 있는지 적어 둔다.
// 모듈을 불러올 때는 채널을 열거나 저장소를 건드리지 않는다.

const CHANNEL_NAME = 'studyroom-auth';
// BroadcastChannel 이 없는 브라우저는 localStorage 의 storage 이벤트로 대신 알린다.
export const AUTH_EVENT_KEY = 'studyroom-auth-event';
// 이 탭의 조회 캐시·문의 초안을 불러온 계정. 새로고침해도 남도록 sessionStorage 에 둔다.
export const TAB_ACCOUNT_KEY = 'studyroom-tab-account';

// 같은 탭의 다른 채널 객체도 메시지를 받으므로, 보낸 탭을 적어 두고 자기 신호는 버린다.
const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const hasBroadcastChannel = () => typeof BroadcastChannel !== 'undefined';

// type: 'login' | 'logout' | 'expired'
export const broadcastAuth = type => {
  const message = { type, tab: tabId, at: Date.now() };
  try {
    if (hasBroadcastChannel()) {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage(message);
      channel.close();
    } else {
      localStorage.setItem(AUTH_EVENT_KEY, JSON.stringify(message));
      localStorage.removeItem(AUTH_EVENT_KEY);
    }
  } catch {
    // 알리지 못해도 이 탭의 정리는 이미 끝났다. 다른 탭은 401 이나 새로고침 때 정리된다.
  }
};

// 다른 탭이 보낸 신호의 type 을 listener 에 넘긴다. 돌려준 함수로 구독을 끝낸다.
export const onAuthBroadcast = listener => {
  const deliver = message => {
    if (!message || message.tab === tabId || typeof message.type !== 'string')
      return;
    listener(message.type);
  };

  if (hasBroadcastChannel()) {
    let channel;
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      // 채널을 열지 못하면 이 탭은 새로고침 때 라우터가 계정을 맞춘다.
      return () => {};
    }
    channel.onmessage = event => deliver(event.data);
    return () => channel.close();
  }

  const onStorage = event => {
    if (event.key !== AUTH_EVENT_KEY || !event.newValue) return;
    let message;
    try {
      message = JSON.parse(event.newValue);
    } catch {
      // 깨진 값은 버린다.
      return;
    }
    deliver(message);
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
};

// 계정은 /users/me 의 userId 로 가린다. 학번은 탭 저장소에 남기지 않는다.
// userId 가 없으면 null 이다. 누구 것인지 모르는 데이터는 같은 계정으로 보지 않는다.
export const accountKey = me =>
  me?.userId === undefined || me?.userId === null ? null : String(me.userId);

export const readTabAccount = () => {
  try {
    return sessionStorage.getItem(TAB_ACCOUNT_KEY);
  } catch {
    return null;
  }
};

export const writeTabAccount = account => {
  try {
    if (account !== null) {
      sessionStorage.setItem(TAB_ACCOUNT_KEY, account);
      return;
    }
  } catch {
    // 적지 못하면 아래에서 지운다. 남은 앞 계정과 거듭 비교해 새 계정의 캐시를 지우지 않게 한다.
  }
  try {
    sessionStorage.removeItem(TAB_ACCOUNT_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 문의 초안도 남지 않는다(inquiryDraft.js).
  }
};

// 로그인하며 캐시와 초안을 비운 탭은 어느 계정의 데이터도 들고 있지 않다.
export const forgetTabAccount = () => writeTabAccount(null);
