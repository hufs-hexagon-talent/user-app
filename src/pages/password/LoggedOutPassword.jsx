import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLoggedOutPassword } from '../../api/user.api';
import { Button, Label, TextInput } from 'flowbite-react';
import { useCustomSnackbars } from '../../components/snackbar/SnackBar';
import { resetPasswordErrorMessage } from './emailVerifyMessages';
import { getPasswordResetToken } from './passwordResetToken';
import { PASSWORD_RULE_TEXT, validateNewPassword } from './passwordRule';

// 이 화면은 재설정 토큰을 지우지 않고 로그아웃도 하지 않는다. 주소만 옮긴다.
// 라우터는 토큰이 없으면 이 주소를 다른 곳으로 보낸다. react-router 는 주소 변경을 낮은 우선순위로 반영하므로,
// 이동 직후에 토큰을 지우면(로그아웃도 토큰을 지운다) 라우터가 아직 이 주소인 채로 먼저 렌더해 그 리다이렉트가 이동을 덮어쓴다.
// 토큰은 주소가 실제로 바뀐 뒤 라우터가 지운다(router.jsx 의 PasswordResetTokenScope). 서버도 한 번 쓴 토큰을 다시 받지 않는다.
// loginNavigateOptions: 초기 비밀번호로 로그인한 학생이 메일 인증으로 첫 비밀번호를 정하는 경우에 라우터가 넘긴다.
// 옮겨 간 라우트가 로그아웃한다.
const LoggedOutPassword = ({ loginNavigateOptions }) => {
  const { mutateAsync: doPasswordChange } = useLoggedOutPassword();
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [changing, setChanging] = useState(false);
  // 상태는 다음 렌더에서야 바뀐다. 같은 tick 의 두 번째 탭까지 막으려면 동기 값이어야 한다.
  const changingRef = useRef(false);
  const { openSuccessSnackbar, openErrorSnackbar } = useCustomSnackbars();
  const navigate = useNavigate();

  // 신규 비밀번호
  const handleNewPw = e => {
    setNewPw(e.target.value);
  };

  // 신규 비밀번호 확인
  const handleConfirmNewPw = e => {
    setConfirmNewPw(e.target.value);
  };

  // 비밀번호 변경
  const handleChange = async e => {
    e.preventDefault();
    if (newPw !== confirmNewPw) {
      openErrorSnackbar('비밀번호가 일치하지 않습니다.', 2500);
      return;
    }
    if (newPw === '' || confirmNewPw === '') {
      openErrorSnackbar('비밀번호를 입력한 후 변경하기를 눌러주세요', 2500);
      return;
    }
    // 서버가 규칙을 어긴 비밀번호를 400 으로 되돌린다. 보내기 전에 같은 규칙으로 걸러
    // 학생이 이유를 모른 채 같은 값으로 다시 시도하는 일을 막는다.
    const ruleError = validateNewPassword(newPw);
    if (ruleError) {
      openErrorSnackbar(ruleError, 2500);
      return;
    }
    // 더블탭하면 같은 토큰으로 두 번 보내고, 두 번째 응답이 성공 안내를 실패 안내로 덮는다
    if (changingRef.current) return;
    // 보낼 때 읽는다. 페이지를 떠났다 돌아온 화면에는 토큰이 없다.
    const token = getPasswordResetToken();
    if (!token) {
      openErrorSnackbar(
        '인증이 만료되었습니다. 이메일 인증을 다시 진행해 주세요.',
        2500,
      );
      navigate('/email');
      return;
    }
    changingRef.current = true;
    setChanging(true);
    try {
      await doPasswordChange({ token: token, newPassword: newPw });
      if (loginNavigateOptions) navigate('/login', loginNavigateOptions);
      else navigate('/login');
      openSuccessSnackbar('비밀번호가 성공적으로 변경되었습니다.', 2500);
    } catch (error) {
      // 서버 원문은 띄우지 않는다. 재설정 토큰이 만료됐거나 이미 쓰였으면 이메일 인증부터 다시 하게 보낸다.
      const { message, reauth } = resetPasswordErrorMessage(error);
      openErrorSnackbar(message, 2500);
      if (reauth) navigate('/email');
    } finally {
      changingRef.current = false;
      setChanging(false);
    }
  };
  //todo : 비밀번호 보이게 하는거
  return (
    <div>
      <div className="flex flex-col items-center justify-center">
        <div className="mt-10 text-2xl mb-4">비밀번호 변경</div>
        <form id="form" className="flex flex-col max-w-md w-full gap-4">
          <div>
            <div className="mb-2 block">
              <Label htmlFor="newPassword" value="새 비밀번호" />
            </div>
            <TextInput
              onChange={handleNewPw}
              id="newPassword"
              type="password"
              placeholder="새 비밀번호를 입력해주세요"
              required
              helperText={PASSWORD_RULE_TEXT}
            />
          </div>
          <div>
            <div className="mb-2 block">
              <Label htmlFor="confirmPassword" value="새 비밀번호 확인" />
            </div>
            <TextInput
              onChange={handleConfirmNewPw}
              id="confirmPassword"
              type="password"
              placeholder="새 비밀번호를 한번 더 입력해주세요"
              required
            />
          </div>
          <Button
            onClick={handleChange}
            className="mt-10 mb-10"
            color="dark"
            disabled={changing}
            type="submit">
            {changing ? '변경 중...' : '변경하기'}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default LoggedOutPassword;
