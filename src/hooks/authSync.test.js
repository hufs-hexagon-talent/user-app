import { vi } from 'vitest';
import {
  accountKey,
  AUTH_EVENT_KEY,
  broadcastAuth,
  forgetTabAccount,
  onAuthBroadcast,
  readTabAccount,
  TAB_ACCOUNT_KEY,
  writeTabAccount,
} from './authSync';

// 브라우저의 BroadcastChannel 대신 쓴다. 같은 이름의 다른 채널 객체에 바로 전한다.
const openChannels = new Set();
class FakeChannel {
  constructor(name) {
    this.name = name;
    this.onmessage = null;
    openChannels.add(this);
  }

  postMessage(data) {
    openChannels.forEach(other => {
      if (other !== this && other.name === this.name)
        other.onmessage?.({ data });
    });
  }

  close() {
    openChannels.delete(this);
  }
}

beforeEach(() => {
  openChannels.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('탭 사이 로그인 신호', () => {
  it('다른 탭이 보낸 신호만 받고 자기 신호는 버린다', () => {
    vi.stubGlobal('BroadcastChannel', FakeChannel);
    const received = [];
    const off = onAuthBroadcast(type => received.push(type));

    broadcastAuth('logout');
    expect(received).toEqual([]);

    // 다른 탭의 채널 객체가 보낸 것으로 친다.
    const otherTab = new FakeChannel([...openChannels][0].name);
    otherTab.postMessage({ type: 'logout', tab: 'other-tab', at: 1 });
    expect(received).toEqual(['logout']);

    off();
    otherTab.close();
    expect(openChannels.size).toBe(0);
  });

  it('보낼 때 연 채널은 바로 닫는다', () => {
    vi.stubGlobal('BroadcastChannel', FakeChannel);

    broadcastAuth('login');

    expect(openChannels.size).toBe(0);
  });

  it('BroadcastChannel 이 없으면 storage 이벤트로 주고받는다', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const storage = { setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    const received = [];
    const off = onAuthBroadcast(type => received.push(type));

    broadcastAuth('expired');
    expect(storage.setItem).toHaveBeenCalledWith(
      AUTH_EVENT_KEY,
      expect.stringContaining('"type":"expired"'),
    );
    expect(storage.removeItem).toHaveBeenCalledWith(AUTH_EVENT_KEY);

    window.dispatchEvent(
      new window.StorageEvent('storage', {
        key: AUTH_EVENT_KEY,
        newValue: JSON.stringify({ type: 'logout', tab: 'other-tab', at: 1 }),
      }),
    );
    // 지울 때 나는 이벤트(newValue 없음)는 신호가 아니다.
    window.dispatchEvent(
      new window.StorageEvent('storage', {
        key: AUTH_EVENT_KEY,
        newValue: null,
      }),
    );
    expect(received).toEqual(['logout']);

    off();
  });

  // 로그아웃의 finally 안에서 부른다. 던지면 화면 정리가 끝나지 않는다.
  it('알리지 못해도 예외가 밖으로 나가지 않는다', () => {
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        constructor() {
          throw new Error('SecurityError');
        }
      },
    );

    expect(() => broadcastAuth('logout')).not.toThrow();
  });
});

describe('탭의 계정 기록', () => {
  it('계정은 userId 로 가리고, 없으면 null 이다', () => {
    expect(accountKey({ userId: 41, serial: '202512345' })).toBe('41');
    expect(accountKey({ serviceRole: 'USER' })).toBeNull();
    expect(accountKey(undefined)).toBeNull();
  });

  it('적은 계정을 sessionStorage 에서 다시 읽는다', () => {
    writeTabAccount('41');

    expect(sessionStorage.getItem(TAB_ACCOUNT_KEY)).toBe('41');
    expect(readTabAccount()).toBe('41');
  });

  it('잊으면 기록이 없다', () => {
    writeTabAccount('41');
    forgetTabAccount();

    expect(readTabAccount()).toBeNull();
  });
});
