import {
  DELETE_FAILED_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
  profileImageErrorMessage,
} from './profileImageErrorMessage';

const error = (status, code) => ({ response: { status, data: { code } } });

describe('profileImageErrorMessage', () => {
  it('서버 오류 코드를 학생용 문구로 바꾼다', () => {
    expect(profileImageErrorMessage(error(415, 'USER-021'))).toBe('JPEG, PNG 사진만 올릴 수 있습니다.');
    expect(profileImageErrorMessage(error(415, 'USER-022'))).toContain('HEIC');
    expect(profileImageErrorMessage(error(413, 'USER-023'))).toContain('너무 큽니다');
    expect(profileImageErrorMessage(error(503, 'USER-024'))).toContain('요청이 많습니다');
    expect(profileImageErrorMessage(error(503, 'USER-025'))).toBe('지금은 프로필 사진을 바꿀 수 없습니다.');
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
