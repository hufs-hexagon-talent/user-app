import { maskEmail } from './maskEmail';

describe('maskEmail', () => {
  it('아이디 앞 두 글자와 도메인만 남긴다', () => {
    expect(maskEmail('gildong@hufs.ac.kr')).toBe('gi***@hufs.ac.kr');
  });

  it('아이디가 두 글자 이하면 한 글자만 남긴다', () => {
    expect(maskEmail('ab@hufs.ac.kr')).toBe('a***@hufs.ac.kr');
    expect(maskEmail('a@hufs.ac.kr')).toBe('a***@hufs.ac.kr');
  });

  it('이메일 모양이 아니면 빈 문자열이다', () => {
    expect(maskEmail('')).toBe('');
    expect(maskEmail('no-at-sign')).toBe('');
    expect(maskEmail('@hufs.ac.kr')).toBe('');
    expect(maskEmail(null)).toBe('');
  });
});
