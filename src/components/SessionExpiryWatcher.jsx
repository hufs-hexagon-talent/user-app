import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'react-simple-snackbar';
import { useRecoilState } from 'recoil';

import { bumpAuthEpoch } from '../api/authEpoch';
import {
  clearSessionExpiredHandler,
  setSessionExpiredHandler,
} from '../api/session';
import { fetchMe } from '../api/user.api';
import { authState } from '../hooks/authState';
import {
  accountKey,
  broadcastAuth,
  onAuthBroadcast,
} from '../hooks/authSync';
import { clearInquiryDraft } from '../pages/inquiry/inquiryDraft';
import { queryClient } from '../queryClient';

/**
 * 토큰 갱신 실패를 감지해 로그인 화면으로 되돌린다.
 *
 * axios 인터셉터는 React 트리 밖에 있어 라우터·상태에 직접 접근할 수 없으므로,
 * 이 컴포넌트가 마운트되는 동안 처리 함수를 등록해 둔다.
 * 로그인 여부는 화면이 들고 있는 상태로 판단한다. 인증 상태를 저장소에
 * 보관하든 안 하든 같게 동작해야 하기 때문이다.
 */
const SessionExpiryWatcher = () => {
  const [auth, setAuth] = useRecoilState(authState);
  const navigate = useNavigate();
  const [openSnackbar] = useSnackbar({
    position: 'top-right',
    style: {
      backgroundColor: '#FF3333',
    },
  });

  // 동시에 여러 요청이 401 이어도 한 번만 처리한다. 다시 로그인하면 풀린다.
  const handled = useRef(false);
  useEffect(() => {
    if (auth.isAuthenticated) handled.current = false;
  }, [auth.isAuthenticated]);

  // 상태를 내리는 것과 화면을 옮기는 것을 나눈다. 여기서 바로 이동하면
  // 라우터가 아직 로그인 상태로 렌더돼 있어 /login 라우트가 없고,
  // * 폴백이 주소를 / 로 덮어써 학생이 만료 안내만 보고 홈으로 튕긴다.
  const redirectPending = useRef(false);

  // 등록은 한 번만 하되 항상 최신 상태를 보도록 ref 로 감싼다
  const onSessionExpired = useRef(() => {});
  onSessionExpired.current = () => {
    // 로그인한 적 없는 상태의 401 은 무시한다
    if (!auth.isAuthenticated) return;
    if (handled.current) return;
    handled.current = true;

    setAuth({ isAuthenticated: false });
    // 만료된 계정의 조회 결과(이름·예약·출석 QR)를 메모리에 남기지 않는다
    queryClient.clear();
    // 문의 초안도 같다. 다시 로그인하면 어차피 지운다(useAuth.login).
    clearInquiryDraft();
    // 쿠키는 탭이 함께 쓴다. 다른 탭도 이 계정의 화면을 내리게 알린다.
    broadcastAuth('expired');
    openSnackbar('로그인이 만료되었습니다. 다시 로그인해 주세요.', 4000);
    redirectPending.current = true;
  };

  // 다른 탭에서 로그아웃했거나 세션이 만료됐다. 이 탭에 남은 앞 계정의 데이터를 내린다.
  // 이 탭이 다시 알리지는 않는다.
  const onOtherTabSignedOut = useRef(() => {});
  onOtherTabSignedOut.current = () => {
    // 쿠키는 이미 다른 계정의 것이거나 없다. 이 탭이 보내 둔 요청을 다시 보내지 않는다.
    bumpAuthEpoch();
    clearInquiryDraft();
    if (!auth.isAuthenticated) return;
    if (handled.current) return;
    handled.current = true;

    setAuth({ isAuthenticated: false });
    queryClient.clear();
    redirectPending.current = true;
  };

  // 다른 탭에서 로그인했다. 같은 계정이 다시 로그인한 것이면 이 탭의 화면과 입력을 그대로 두고,
  // 다른 계정이거나 확인하지 못하면 앞 계정의 화면을 내린다. 로그아웃 상태의 탭은 그대로 둔다.
  const onOtherTabSignedIn = useRef(async () => {});
  onOtherTabSignedIn.current = async () => {
    if (!auth.isAuthenticated) return;
    const held = accountKey(queryClient.getQueryData(['me']));
    let current = null;
    try {
      current = accountKey(await fetchMe());
    } catch {
      // 지금 쿠키의 계정을 모르면 다른 계정으로 본다.
    }
    if (held !== null && held === current) return;
    onOtherTabSignedOut.current();
  };

  // 로그인 상태가 실제로 내려간 렌더 이후에 옮긴다. 그때는 /login 라우트가 있다.
  useEffect(() => {
    if (!redirectPending.current || auth.isAuthenticated) return;
    redirectPending.current = false;
    navigate('/login', { replace: true });
  }, [auth.isAuthenticated, navigate]);

  useEffect(() => {
    setSessionExpiredHandler(() => onSessionExpired.current());
    return () => clearSessionExpiredHandler();
  }, []);

  useEffect(
    () =>
      onAuthBroadcast(type => {
        if (type === 'login') onOtherTabSignedIn.current();
        else if (type === 'logout' || type === 'expired')
          onOtherTabSignedOut.current();
      }),
    [],
  );

  return null;
};

export default SessionExpiryWatcher;
