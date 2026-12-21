// 등록된 이메일이 어느 메일함인지 알아볼 만큼만 보여 준다. 초기 비밀번호 화면은 학번만 아는 사람도 볼 수 있다.
// gildong@hufs.ac.kr → gi***@hufs.ac.kr
export const maskEmail = email => {
  if (typeof email !== 'string') return '';
  const at = email.lastIndexOf('@');
  if (at <= 0) return '';
  const local = email.slice(0, at);
  const shown = local.slice(0, local.length > 2 ? 2 : 1);
  return `${shown}***${email.slice(at)}`;
};
