import {
  DELETE_FAILED_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
  profileImageErrorMessage,
} from './profileImageErrorMessage';

const error = (status, code) => ({ response: { status, data: { code } } });

describe('profileImageErrorMessage', () => {
  it('서버 오류 코드를 학생용 문구로 바꾼다', () => {
    expect(profileImageErrorMessage(error(415, 'USER-023'))).toBe('JPEG, PNG 사진만 올릴 수 있습니다.');
    expect(profileImageErrorMessage(error(415, 'USER-024'))).toContain('HEIC');
    expect(profileImageErrorMessage(error(413, 'USER-025'))).toContain('너무 큽니다');
    expect(profileImageErrorMessage(error(503, 'USER-026'))).toContain('요청이 많습니다');
    expect(profileImageErrorMessage(error(503, 'USER-027'))).toBe('지금은 프로필 사진을 바꿀 수 없습니다.');
  });

  it('초기 비밀번호 변경 안내(USER-021)와 이메일 인증 안내(USER-022)는 사진 문구로 바꾸지 않는다', () => {
    expect(profileImageErrorMessage(error(403, 'USER-021'))).toBe(UPLOAD_FAILED_MESSAGE);
    expect(profileImageErrorMessage(error(403, 'USER-022'))).toBe(UPLOAD_FAILED_MESSAGE);
  });

  it('모르는 코드는 상태로 가르고, 그래도 모르면 올리기와 지우기 기본 문구를 쓴다', () => {
    expect(profileImageErrorMessage(error(413, undefined))).toContain('너무 큽니다');
    expect(profileImageErrorMessage(error(500, 'SYS-001'))).toBe(UPLOAD_FAILED_MESSAGE);
    expect(profileImageErrorMessage(error(500, 'SYS-001'), 'delete')).toBe(DELETE_FAILED_MESSAGE);
    expect(profileImageErrorMessage(new Error('Network Error'))).toBe(UPLOAD_FAILED_MESSAGE);
  });

  it('세션 만료는 다른 화면이 안내하므로 문구를 내지 않는다', () => {
    expect(profileImageErrorMessage({ sessionExpired: true })).toBeNull();
  });
});
