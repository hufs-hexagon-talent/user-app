import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { useSnackbar } from 'react-simple-snackbar';
import { useSetRecoilState } from 'recoil';
import { useMe, isAuthError } from './api/user.api';
import FadeLoader from 'react-spinners/FadeLoader';

import useAuth from './hooks/useAuth';
import { authState } from './hooks/authState';
import {
  accountKey,
  readTabAccount,
  writeTabAccount,
} from './hooks/authSync';
import { clearInquiryDraft } from './pages/inquiry/inquiryDraft';
import { queryClient } from './queryClient';

import Footer from './components/footer/Footer';
import NavigationBar from './components/navbar/NavigationBar';
import ConnectionError from './components/ConnectionError';
import SessionExpiryWatcher from './components/SessionExpiryWatcher';
import ScrollToTop from './components/ScrollToTop';
import HomeScreenGuide from './components/homeScreenGuide/HomeScreenGuide';

import Check from './pages/check/CheckRoom';
import LoginPage from './pages/login/LoginPage';
import Notice from './pages/notice/notice';
import OtpPage from './pages/OtpPage/OtpPage';
import RoomPage from './pages/rooms/room/RoomPage';
import QrCheck from './pages/qrcheck/QrCheck';
import LoggedInPassword from './pages/password/LoggedInPassword';
import LoggedOutPassword from './pages/password/LoggedOutPassword';
import {
  clearPasswordResetToken,
  hasPasswordResetToken,
  subscribePasswordResetToken,
} from './pages/password/passwordResetToken';
import EmailVerify from './pages/password/EmailVerify';
import MyPage from './pages/mypage/MyPage';
import EmailSend from './pages/email/EmailSend';
import MyInquiries from './pages/inquiry/MyInquiries';
import InquiryForm from './pages/inquiry/InquiryForm';
import InquiryDetail from './pages/inquiry/InquiryDetail';

// USER·BLOCKED·ADMIN 세 블록이 공유한다(KIOSK 제외) — BLOCKED 학생이 노쇼 이의를
// 접수하는 주 대상이라 빼면 기능 취지에 어긋난다.
const inquiryRoutes = (
  <>
    <Route path="/inquiry" element={<MyInquiries />} />
    <Route path="/inquiry/new" element={<InquiryForm />} />
    {/* 정적 세그먼트가 먼저 매칭되므로 /inquiry/new 가 :id 에 먹히지 않는다(선언 순서 무관). */}
    <Route path="/inquiry/:id" element={<InquiryDetail />} />
    <Route path="/inquiry/:id/edit" element={<InquiryForm />} />
  </>
);

const PASSWORD_RESET_PATH = '/email/pwreset';

// 비밀번호 재설정 토큰은 재설정 화면에 있는 동안만 쓴다. 다른 주소로 옮기면 버려,
// 같은 탭의 다음 사람이 방문 기록으로 재설정 화면에 돌아와도 앞 학생의 토큰이 없게 한다.
// 연결 오류 화면이 뜬 동안에는 이 컴포넌트가 없어 토큰이 남는다. 본인이 같은 주소에서 이어 갈 수 있고,
// 그 사이 주소가 바뀌었으면 라우터가 다시 뜰 때 여기서 버린다.
// 정리 함수에서 지우지 않는다. StrictMode 가 효과를 한 번 더 돌릴 때 방금 받은 토큰이 지워진다.
const PasswordResetTokenScope = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname !== PASSWORD_RESET_PATH) clearPasswordResetToken();
  }, [pathname]);
  return null;
};

const RouterComponent = () => {
  const { loggedIn } = useAuth();
  const setAuth = useSetRecoilState(authState);
  const { data: me, status, error, refetch } = useMe();
  const serviceRole = me?.serviceRole;
  const [openSnackbar] = useSnackbar({
    position: 'top-right',
    style: {
      backgroundColor: '#FF3333',
    },
  });
  // 토큰이 생기거나 사라지면 다시 렌더해 아래 재설정 화면 라우트를 열고 닫는다.
  const pwResetToken = useSyncExternalStore(
    subscribePasswordResetToken,
    hasPasswordResetToken,
  );

  // 부팅 복원: 서버가 쿠키로 판정한 결과만 화면 상태로 삼는다.
  // 401/403 만 비로그인이고, 네트워크 순단·5xx 는 로그인 여부를 모르는 상태다.
  // 백그라운드 재조회가 실패해도 캐시에 me 가 남아 있으면 로그인 유지로 본다.
  // 진짜 만료는 SessionExpiryWatcher 가 캐시를 지우므로 me 도 함께 사라진다.
  const authFromServer = status === 'success' || me !== undefined;
  const authKnown =
    authFromServer || (status === 'error' && isAuthError(error));

  useEffect(() => {
    if (!authKnown) return;
    setAuth({ isAuthenticated: authFromServer });
  }, [authKnown, authFromServer, setAuth]);

  // 이 탭의 문의 초안(sessionStorage)과 조회 캐시는 그것을 불러온 계정의 것이다.
  // 다른 탭에서 로그아웃하고 다음 사람이 로그인한 뒤 이 탭을 다시 열면, 쿠키는 다음 사람 것인데
  // 초안은 앞 사람 것이다. 탭의 계정을 적어 두고 복원한 계정과 맞춰 본다.
  // 부팅 복원에서는 라우트가 열리기 전(아래 로더 단계)에 실행돼 접수 폼이 앞 사람 초안을 읽지 못한다.
  useEffect(() => {
    if (me === undefined) return;
    const account = accountKey(me);
    const owner = readTabAccount();
    if (account !== null && account === owner) return;
    // 누구 것인지 모르는 초안도 버린다.
    clearInquiryDraft();
    if (account !== null && owner !== null) {
      // me 는 방금 복원한 계정의 것이라 남긴다. 지우면 다시 묻는 동안 이 효과가 거듭 돈다.
      queryClient.removeQueries({
        predicate: query => query.queryKey[0] !== 'me',
      });
    }
    writeTabAccount(account);
  }, [me]);

  // 최초 복원은 한 번만 기다린다. 이후에 쿼리가 잠시 pending 이 되어도
  // 로더로 되돌아가 화면 전체를 언마운트하지 않는다.
  // 언마운트하면 자식들의 재구독이 다시 pending 을 만들어 무한 반복이 된다.
  const [bootDone, setBootDone] = useState(false);
  useEffect(() => {
    if (authKnown) setBootDone(true);
  }, [authKnown]);

  // 로그인 여부를 모르는 오류에서 로그아웃 처리를 하면 멀쩡한 세션을 버리게 된다.
  // 사용 중이던 화면을 덮지 않도록, 보여줄 데이터조차 없을 때만 오류 화면을 낸다.
  if (status === 'error' && !isAuthError(error) && me === undefined)
    return <ConnectionError error={error} onRetry={refetch} />;

  // 화면 상태가 서버 판정과 일치하기 전에 라우트를 렌더하면
  // 아래 * 라우트가 딥링크를 / 로 지워버린다. 일치할 때까지 기다린다.
  if (!bootDone || loggedIn !== authFromServer)
    return (
      <div className="flex items-center justify-center h-screen">
        <FadeLoader />
      </div>
    );

  // 기본 비밀번호(=학번)를 쓰는 동안에는 비밀번호 변경 화면에만 머무르게 한다.
  // 로그인 직후 이동은 LoginPage 가 하지만 새로고침·주소 입력으로 벗어날 수 있었다.
  // 서버가 값을 안 내려주는 동안에는(=== true 가 아니면) 평소대로 동작한다.
  if (loggedIn && me?.isPasswordChangeRequired === true)
    return (
      <BrowserRouter basename={'/'}>
        <SessionExpiryWatcher />
        <ScrollToTop />
        <PasswordResetTokenScope />
        <div className="min-h-screen flex flex-col">
          <NavigationBar showSnackbar={openSnackbar} locked />
          <div className="flex-grow">
            <div className="mx-auto mt-6 max-w-2xl px-4 text-center text-gray-600">
              처음 로그인해 비밀번호가 학번 그대로입니다. 비밀번호를 바꾼 뒤에
              예약을 이용할 수 있습니다.
            </div>
            <Routes>
              <Route path="/password" element={<LoggedInPassword />} />
              <Route path="/notice" element={<Notice />} />
              <Route path="*" element={<Navigate to="/password" replace />} />
            </Routes>
          </div>
          <Footer showSnackbar={openSnackbar} />
        </div>
      </BrowserRouter>
    );

  return (
    <BrowserRouter basename={'/'}>
      <SessionExpiryWatcher />
      <ScrollToTop />
      <PasswordResetTokenScope />
      {/* 비밀번호를 바꿔야 하는 동안(위 분기)과 출석 키오스크 계정에는 띄우지 않는다. */}
      {loggedIn && serviceRole && serviceRole !== 'KIOSK' && (
        <HomeScreenGuide />
      )}
      <div className="min-h-screen flex flex-col">
        <NavigationBar showSnackbar={openSnackbar} />

        <div className="flex-grow">
          <Routes>
            <Route path="/" element={<RoomPage />} />
            {loggedIn && (
              <Route path="/password" element={<LoggedInPassword />} />
            )}

            {loggedIn &&
              (serviceRole === 'USER' || serviceRole === 'BLOCKED') && (
                <>
                  <Route path="/notice" element={<Notice />} />
                  <Route path="/check" element={<Check />} />
                  <Route path="/otp" element={<OtpPage />} />
                  <Route path="/mypage" element={<MyPage />} />
                  <Route path="/emailSend" element={<EmailSend />} />
                  {inquiryRoutes}
                </>
              )}
            {loggedIn && serviceRole === 'ADMIN' && (
              <>
                <Route path="/notice" element={<Notice />} />
                <Route path="/otp" element={<OtpPage />} />
                <Route path="/check" element={<Check />} />
                <Route path="/mypage" element={<MyPage />} />
                <Route path="/emailSend" element={<EmailSend />} />
                {inquiryRoutes}
              </>
            )}
            {loggedIn && serviceRole === 'KIOSK' && (
              <>
                <Route path="/notice" element={<Notice />} />
                <Route path="/qrcheck" element={<QrCheck />} />
              </>
            )}
            {!loggedIn && (
              <>
                <Route
                  path={PASSWORD_RESET_PATH}
                  element={
                    pwResetToken ? <LoggedOutPassword /> : <Navigate to="/" />
                  }
                />
                <Route path="/notice" element={<Notice />} />
                <Route path="/email" element={<EmailVerify />} />
                <Route path="/login" element={<LoginPage />} />
              </>
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
        <Footer showSnackbar={openSnackbar} />
      </div>
    </BrowserRouter>
  );
};

export default RouterComponent;
