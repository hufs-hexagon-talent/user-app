import { OUTPUT_MAX_EDGE, outputEdge } from './cropImage';

describe('outputEdge', () => {
  it('자를 영역이 크면 640 으로 줄인다', () => {
    expect(outputEdge({ width: 3000, height: 3000 })).toBe(OUTPUT_MAX_EDGE);
  });

  it('작은 영역은 키우지 않고, 소수 픽셀은 반올림한다', () => {
    expect(outputEdge({ width: 320.4, height: 320.4 })).toBe(320);
    expect(outputEdge({ width: 0.2, height: 0.2 })).toBe(1);
  });

  it('가로세로가 조금 다르면 짧은 변을 쓴다', () => {
    expect(outputEdge({ width: 500, height: 498 })).toBe(498);
  });
});
