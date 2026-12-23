import {
  buildSections,
  countPending,
  EFFECTIVE_DATE,
  INTRO,
  PENDING,
  SUMMARY,
} from './privacyPolicyContent';

// 이 파일은 시행일을 목으로 바꾸지 않는다. 실제 값으로 게시 조건을 본다.
const allContent = () => [INTRO, SUMMARY, buildSections(EFFECTIVE_DATE)];

describe('처리방침 본문 데이터', () => {
  it('1절부터 14절까지 모두 있다', () => {
    const numbers = buildSections(EFFECTIVE_DATE).map(section =>
      Number(section.title.split('.')[0]),
    );
    expect(numbers).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
  });

  // 지금은 본문에 빈 값이 있어 아래 게시 보호 테스트가 조건을 타지 않는다. 세는 함수가 고장 나면
  // 그때 조용히 통과하므로 문단, 중첩 목록, 표 칸에 하나씩 넣어 따로 확인한다.
  it('문단, 중첩 목록, 표 칸의 미확정 값을 센다', () => {
    expect(
      countPending([
        { type: 'paragraph', text: ['앞 ', PENDING, ' 뒤'] },
        { type: 'list', items: [{ text: '목록', items: [PENDING] }] },
        { type: 'table', head: ['항목'], rows: [[PENDING]] },
      ]),
    ).toBe(3);
  });

  it('시행일이 있으면 미확정 값이 하나도 없다', () => {
    if (EFFECTIVE_DATE !== null) {
      expect(countPending(allContent())).toBe(0);
    }
  });
});
