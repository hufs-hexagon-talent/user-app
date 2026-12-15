import { useSyncExternalStore } from 'react';

// Android 의 Chrome 같은 브라우저는 학생 웹을 설치할 수 있다고 판단하면 beforeinstallprompt 이벤트를 보낸다.
// 이 이벤트를 붙잡아 두면 나중에 버튼을 눌렀을 때 브라우저의 설치 창을 띄울 수 있다.
// 이벤트는 페이지를 열자마자 오므로 로그인이나 시트보다 먼저, index.jsx 에서 받기 시작한다.

let deferredEvent = null;
const listeners = new Set();
let started = false;

const notify = () => listeners.forEach(listener => listener());

export const startInstallPromptCapture = (win = window) => {
  if (started) return;
  started = true;
  win.addEventListener('beforeinstallprompt', event => {
    // 브라우저가 스스로 띄우는 설치 안내를 막고, 학생이 시트의 버튼을 누를 때 띄운다.
    event.preventDefault();
    deferredEvent = event;
    notify();
  });
  win.addEventListener('appinstalled', () => {
    deferredEvent = null;
    notify();
  });
};

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const hasPrompt = () => deferredEvent !== null;

export const useInstallPromptAvailable = () =>
  useSyncExternalStore(subscribe, hasPrompt, () => false);

// 설치 창을 띄우고 학생의 선택('accepted' 또는 'dismissed')을 돌려준다.
// 한 이벤트로는 설치 창을 한 번만 띄울 수 있어서 띄운 뒤에는 버린다.
export const promptInstall = async () => {
  const event = deferredEvent;
  if (!event) return 'unavailable';
  deferredEvent = null;
  notify();
  await event.prompt();
  const choice = await event.userChoice;
  return choice?.outcome ?? 'dismissed';
};

// 테스트에서 모듈 상태를 처음으로 되돌린다.
export const resetInstallPromptForTest = () => {
  deferredEvent = null;
  started = false;
  listeners.clear();
};
