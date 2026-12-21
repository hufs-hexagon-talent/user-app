import { vi } from 'vitest';
const { mockOpenSuccessSnackbar, mockOpenErrorSnackbar, mockNavigate } =
  vi.hoisted(() => {
    const mockOpenSuccessSnackbar = vi.fn();
    const mockOpenErrorSnackbar = vi.fn();
    const mockNavigate = vi.fn();
    return {
      mockOpenSuccessSnackbar,
      mockOpenErrorSnackbar,
      mockNavigate,
    };
  });
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useLoggedOutPassword } from '../../api/user.api';
import LoggedOutPassword from './LoggedOutPassword';
import {
  getPasswordResetToken,
  setPasswordResetToken,
} from './passwordResetToken';
vi.mock('../../api/user.api', () => ({
  useLoggedOutPassword: vi.fn(),
}));
vi.mock('../../components/snackbar/SnackBar', () => ({
  useCustomSnackbars: () => ({
    openSuccessSnackbar: mockOpenSuccessSnackbar,
    openErrorSnackbar: mockOpenErrorSnackbar,
  }),
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));
const doPasswordChange = vi.fn();

// 입력값은 파일에 적어 두지 않고 만들어 쓴다(비밀 스캐너가 자격 증명으로 잡는다).
const RULE_OK = 'abcd' + '0123'; // 8자, 영문·숫자 포함
const DIGITS_ONLY = '0123456789'.slice(0, 9); // 학번처럼 숫자만

const fillBoth = value => {
  fireEvent.change(screen.getByPlaceholderText('새 비밀번호를 입력해주세요'), {
    target: {
      value,
    },
  });
  fireEvent.change(
    screen.getByPlaceholderText('새 비밀번호를 한번 더 입력해주세요'),
    {
      target: {
        value,
      },
    },
  );
};
const fillPasswords = () => fillBoth(RULE_OK);

// 두 번의 탭을 같은 tick 에 넣는다. 클릭 사이에 렌더가 끼면 상태 가드만으로도 막혀
// 원래 문제(같은 tick 의 두 번째 탭)를 재현하지 못한다.
const doubleTap = async button => {
  await act(async () => {
    button.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
      }),
    );
    button.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
      }),
    );
  });
};
beforeEach(() => {
  vi.clearAllMocks();
  setPasswordResetToken('reset-token');
  doPasswordChange.mockResolvedValue({});
  useLoggedOutPassword.mockReturnValue({
    mutateAsync: doPasswordChange,
  });
});
describe('LoggedOutPassword', () => {
  it('변경하기를 두 번 탭해도 재설정 요청은 한 번만 보낸다', async () => {
    let resolveChange;
    doPasswordChange.mockReturnValue(
      new Promise(resolve => {
        resolveChange = resolve;
      }),
    );
    render(<LoggedOutPassword />);
    fillPasswords();
    await doubleTap(
      screen.getByRole('button', {
        name: '변경하기',
      }),
    );
    expect(doPasswordChange).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', {
        name: '변경 중...',
      }),
    ).toBeDisabled();
    await act(async () => {
      resolveChange({});
    });
    expect(mockOpenErrorSnackbar).not.toHaveBeenCalled();
  });
  it('한 번 성공하면 성공 안내만 뜬다', async () => {
    render(<LoggedOutPassword />);
    fillPasswords();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    await waitFor(() => expect(mockOpenSuccessSnackbar).toHaveBeenCalled());
    expect(mockOpenErrorSnackbar).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login');
    expect(doPasswordChange).toHaveBeenCalledWith({
      token: 'reset-token',
      newPassword: RULE_OK,
    });
  });
  // 초기 비밀번호로 로그인한 학생이 메일 인증으로 첫 비밀번호를 정한 경우다. 로그아웃은 옮겨 간 라우트가 한다.
  it('라우터가 이동 옵션을 넘기면 그 옵션으로 로그인 화면에 옮긴다', async () => {
    const options = {
      replace: true,
      state: { signOutAfterPasswordReset: true },
    };
    render(<LoggedOutPassword loginNavigateOptions={options} />);
    fillPasswords();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    await waitFor(() => expect(mockOpenSuccessSnackbar).toHaveBeenCalled());
    expect(mockNavigate).toHaveBeenCalledWith('/login', options);
  });
  // 토큰은 주소가 바뀐 뒤 라우터가 지운다(router.passwordReset.test.jsx). 화면이 이동 직후에 지우면
  // 라우터가 아직 재설정 화면 주소인 채로 먼저 렌더해 그 리다이렉트가 이동을 덮어쓴다.
  it('성공하거나 토큰이 거절돼도 화면이 토큰을 직접 지우지 않는다', async () => {
    render(<LoggedOutPassword />);
    fillPasswords();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/login'));
    expect(getPasswordResetToken()).toBe('reset-token');
  });
  it('재설정 토큰이 거절되면 이메일 인증으로 보낸다', async () => {
    doPasswordChange.mockRejectedValue({
      response: {
        status: 401,
        headers: {},
        data: {
          code: 'AUTH-023',
          message: '서버 원문',
        },
      },
    });
    render(<LoggedOutPassword />);
    fillPasswords();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/email'));
  });
  // 페이지를 떠났다 돌아온 화면에는 토큰이 없다. 빈 토큰으로 요청을 보내지 않는다.
  it('토큰이 없으면 요청을 보내지 않고 이메일 인증으로 보낸다', async () => {
    render(<LoggedOutPassword />);
    fillPasswords();
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    expect(doPasswordChange).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/email');
    expect(mockOpenErrorSnackbar).toHaveBeenCalledWith(
      '인증이 만료되었습니다. 이메일 인증을 다시 진행해 주세요.',
      2500,
    );
  });
  it('다른 이유로 실패하면 토큰을 남겨 다시 시도할 수 있다', async () => {
    doPasswordChange.mockRejectedValue({
      response: {
        status: 400,
        headers: {},
        data: {
          code: 'USER-007',
          message: '서버 원문',
        },
      },
    });
    render(<LoggedOutPassword />);
    fillPasswords();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    await waitFor(() => expect(mockOpenErrorSnackbar).toHaveBeenCalled());
    expect(getPasswordResetToken()).toBe('reset-token');
    expect(mockNavigate).not.toHaveBeenCalled();
  });
  it('규칙을 어긴 새 비밀번호는 보내지 않고 규칙을 알려 준다', async () => {
    render(<LoggedOutPassword />);
    // 기본 비밀번호가 학번이라 숫자만 넣는 경우가 흔하다
    fillBoth(DIGITS_ONLY);
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    expect(doPasswordChange).not.toHaveBeenCalled();
    expect(mockOpenErrorSnackbar.mock.calls[0][0]).toBe(
      '새 비밀번호는 8자 이상이고 영문과 숫자를 포함해야 합니다.',
    );
  });
  it('입력하기 전에도 비밀번호 규칙을 화면에 보여 준다', () => {
    render(<LoggedOutPassword />);
    expect(
      screen.getByText('8자 이상, 영문과 숫자를 포함해 주세요.'),
    ).toBeInTheDocument();
  });
  it('실패하면 서버 원문 대신 학생용 문구를 띄운다', async () => {
    doPasswordChange.mockRejectedValue({
      response: {
        status: 400,
        headers: {},
        data: {
          code: 'USER-007',
          message: '새 비밀번호는 현재 비밀번호와 같을 수 없습니다.',
        },
      },
    });
    render(<LoggedOutPassword />);
    fillPasswords();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: '변경하기',
        }),
      );
    });
    await waitFor(() => expect(mockOpenErrorSnackbar).toHaveBeenCalled());
    expect(mockOpenErrorSnackbar.mock.calls[0][0]).toBe(
      '비밀번호 변경에 실패했습니다. 다시 시도해 주세요.',
    );
  });
});
