import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

import '@studyroom/design/tokens.css';
import './homeScreenGuide.css';

import Logo from '../../assets/logo/logoCes.png';
import { useDialogBehavior } from '../../hooks/useDialogBehavior';

import { readHomeScreenEnv } from './homeScreenEnv';
import { promptInstall, useInstallPromptAvailable } from './installPrompt';

// 휴대폰 브라우저로 로그인한 학생에게 예약 화면(/) 위로 한 번 띄우는 '홈 화면에 추가' 안내 시트다.
// 학생이 시트의 버튼을 누르거나 시트를 닫으면 그 브라우저의 localStorage 에 기록하고 다시 띄우지 않는다.
// 서버는 첫 로그인을 기록하지 않으므로 브라우저마다 따로 판단한다.

export const HOME_SCREEN_GUIDE_SEEN_KEY = 'homeScreenGuideSeen';

const SHOWN_KINDS = new Set([
  'ios-safari',
  'ios-chrome',
  'ios-other',
  'android-chrome',
  'samsung',
  'android-other',
  'in-app',
]);

const readSeen = () => {
  try {
    return window.localStorage.getItem(HOME_SCREEN_GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

const markSeen = () => {
  try {
    window.localStorage.setItem(HOME_SCREEN_GUIDE_SEEN_KEY, '1');
  } catch {
    // 저장할 수 없는 브라우저(사생활 보호 모드 등)에서는 이번 화면에서만 닫는다.
  }
};

const Glyph = ({ label, children }) => (
  <>
    <span className="home-guide-glyph" aria-hidden="true">
      {children}
    </span>
    <span className="sr-only">{label}</span>
  </>
);

const MenuLines = () => (
  <Glyph label="메뉴 버튼">
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round">
      <path d="M4 6h12M4 10h12M4 14h12" />
    </svg>
  </Glyph>
);

const MoreVertical = () => (
  <Glyph label="더보기 버튼">
    <svg viewBox="0 0 20 20" fill="currentColor">
      <circle cx="10" cy="4.5" r="1.7" />
      <circle cx="10" cy="10" r="1.7" />
      <circle cx="10" cy="15.5" r="1.7" />
    </svg>
  </Glyph>
);

const MoreHorizontal = () => (
  <Glyph label="더보기 버튼">
    <svg viewBox="0 0 20 20" fill="currentColor">
      <circle cx="4.5" cy="10" r="1.7" />
      <circle cx="10" cy="10" r="1.7" />
      <circle cx="15.5" cy="10" r="1.7" />
    </svg>
  </Glyph>
);

const Share = () => (
  <Glyph label="공유 버튼">
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d="M7 7.5H5.5v9h9v-9H13" />
      <path d="M10 2.5v9" />
      <path d="M7 5.5l3-3 3 3" />
    </svg>
  </Glyph>
);

const Name = ({ children }) => (
  <span className="home-guide-name">{children}</span>
);

const ADD_AND_CONFIRM = (
  <>
    <Name>홈 화면에 추가</Name>를 누르고 <Name>추가</Name>를 누릅니다.
  </>
);

const IOS_RELOGIN = '홈 화면에서 처음 열 때 한 번 더 로그인합니다.';

const DEFAULT_TITLE = '홈 화면에 추가';
const DEFAULT_LINE = '홈 화면 아이콘을 누르면 예약 화면이 바로 열립니다.';

// 브라우저마다 시트에 보일 제목, 한 줄, 단계, 단계 아래 줄을 고른다.
export const guideContent = (env, promptAvailable) => {
  const base = { title: DEFAULT_TITLE, line: DEFAULT_LINE };

  if (env.kind === 'in-app') {
    const browser = env.os === 'ios' ? 'Safari' : 'Chrome';
    const app = env.appName ?? '이 앱';
    return {
      title: `${browser} 에서 열어 주세요`,
      line: `${app} 안에서는 홈 화면에 추가할 수 없습니다. 주소를 복사해 ${browser} 에 붙여 넣은 뒤 다시 로그인해 주세요.`,
      action: 'copy',
    };
  }

  if (env.os === 'android' && promptAvailable) {
    return { ...base, action: 'install' };
  }

  switch (env.kind) {
    case 'samsung':
      return {
        ...base,
        steps: [
          <>
            화면 아래 <MenuLines /> 를 누릅니다.
          </>,
          <>
            <Name>현재 페이지 추가</Name>를 누릅니다.
          </>,
          <>
            <Name>홈 화면</Name>을 누르고 <Name>추가</Name>를 누릅니다.
          </>,
        ],
      };
    case 'android-chrome':
      return {
        ...base,
        steps: [
          <>
            오른쪽 위 <MoreVertical /> 를 누릅니다.
          </>,
          <>
            <Name>홈 화면에 추가</Name>를 누르고 <Name>설치</Name>를 누릅니다.
          </>,
        ],
      };
    case 'ios-safari':
      if (env.shareInMoreMenu) {
        return {
          ...base,
          steps: [
            <>
              주소창 옆 <MoreHorizontal /> 를 누릅니다.
            </>,
            <>
              <Share /> <Name>공유</Name>를 누릅니다.
            </>,
            ADD_AND_CONFIRM,
          ],
          after: IOS_RELOGIN,
        };
      }
      return {
        ...base,
        steps: [
          <>
            {env.isIPad ? '주소창 오른쪽' : '화면 아래'} <Share /> 를 누릅니다.
          </>,
          ADD_AND_CONFIRM,
        ],
        after: IOS_RELOGIN,
      };
    case 'ios-chrome':
      return {
        ...base,
        steps: [
          <>
            주소창 오른쪽 <Share /> 를 누릅니다.
          </>,
          ADD_AND_CONFIRM,
        ],
        after: IOS_RELOGIN,
      };
    case 'ios-other':
      return {
        ...base,
        steps: [
          <>
            <Share /> <Name>공유</Name>를 누릅니다.
          </>,
          ADD_AND_CONFIRM,
        ],
        after: IOS_RELOGIN,
      };
    default:
      return {
        ...base,
        steps: [
          <>
            브라우저 메뉴에서 <Name>홈 화면에 추가</Name>를 누릅니다.
          </>,
        ],
      };
  }
};

const copyText = async text => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 아래의 예전 방식으로 한 번 더 시도한다.
  }
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  } catch {
    return false;
  }
};

const HomeScreenGuideSheet = ({ env, promptAvailable, onSeen, onClose }) => {
  const dialogRef = useRef(null);
  const [installing, setInstalling] = useState(false);
  const [copyState, setCopyState] = useState('idle');
  // 설치 창을 띄우면 붙잡아 둔 이벤트를 버린다. 설치 창이 떠 있는 동안 시트가 단계 안내로 바뀌지 않게 한다.
  const content = guideContent(env, promptAvailable || installing);
  const siteUrl = `${window.location.origin}/`;

  const close = () => {
    if (!installing) onClose();
  };
  useDialogBehavior(dialogRef, close);

  // 설치 이벤트가 시트를 띄운 뒤에 오면 '확인' 버튼이 '홈 화면에 추가' 버튼으로 바뀐다.
  // 초점이 있던 버튼이 사라지므로 초점을 시트의 첫 버튼으로 다시 옮긴다.
  const actionKind = content.action ?? 'steps';
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.querySelector('button:not([disabled])')?.focus();
    }
  }, [actionKind]);

  const install = async () => {
    setInstalling(true);
    onSeen();
    try {
      await promptInstall();
    } finally {
      setInstalling(false);
      onClose();
    }
  };

  const copy = async () => {
    onSeen();
    setCopyState((await copyText(siteUrl)) ? 'done' : 'failed');
  };

  return createPortal(
    <div
      className="home-guide-scrim"
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}>
      <div
        ref={dialogRef}
        className="home-guide-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-guide-title"
        aria-describedby="home-guide-line">
        <span className="home-guide-icon">
          <img src={Logo} alt="" />
        </span>
        <h2 id="home-guide-title" className="home-guide-title">
          {content.title}
        </h2>
        <p id="home-guide-line" className="home-guide-line">
          {content.line}
        </p>
        {content.steps && (
          <ol className="home-guide-steps">
            {content.steps.map((step, index) => (
              <li key={index}>
                <span className="home-guide-step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )}
        {content.after && <p className="home-guide-after">{content.after}</p>}
        {copyState === 'failed' && <p className="home-guide-url">{siteUrl}</p>}
        <div className="home-guide-actions">
          {content.action === 'install' && (
            <>
              <button
                type="button"
                className="home-guide-action is-primary"
                disabled={installing}
                onClick={install}>
                홈 화면에 추가
              </button>
              <button
                type="button"
                className="home-guide-action"
                disabled={installing}
                onClick={close}>
                닫기
              </button>
            </>
          )}
          {content.action === 'copy' && (
            <>
              <button
                type="button"
                className="home-guide-action is-primary"
                aria-live="polite"
                onClick={copy}>
                {copyState === 'done' ? '복사했습니다' : '주소 복사'}
              </button>
              <button
                type="button"
                className="home-guide-action"
                onClick={close}>
                닫기
              </button>
            </>
          )}
          {!content.action && (
            <button
              type="button"
              className="home-guide-action is-primary"
              onClick={close}>
              확인
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

const HomeScreenGuide = () => {
  const { pathname } = useLocation();
  const [env] = useState(() => readHomeScreenEnv());
  const [open, setOpen] = useState(() => !readSeen());
  const promptAvailable = useInstallPromptAvailable();

  if (!open || pathname !== '/' || !SHOWN_KINDS.has(env.kind)) return null;

  return (
    <HomeScreenGuideSheet
      env={env}
      promptAvailable={promptAvailable}
      onSeen={markSeen}
      onClose={() => {
        markSeen();
        setOpen(false);
      }}
    />
  );
};

export default HomeScreenGuide;
