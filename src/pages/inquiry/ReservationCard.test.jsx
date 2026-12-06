import React from 'react';
import { render, screen } from '@testing-library/react';

import ReservationCard, { reservationStateTone } from './ReservationCard';

const props = {
  when: '26.09.05 (토) 10:00–11:00',
  room: '201호',
  state: '예약',
};

describe('ReservationCard', () => {
  it('날짜와 시간, 호실, 상태를 보여 주고 상태가 없으면 상태 글자를 생략한다', () => {
    const { rerender } = render(<ReservationCard {...props} />);

    expect(screen.getByText('26.09.05 (토) 10:00–11:00')).toBeInTheDocument();
    expect(screen.getByText('201호')).toBeInTheDocument();
    expect(screen.getByText('예약')).toBeInTheDocument();

    rerender(<ReservationCard when={props.when} room={props.room} />);
    expect(screen.queryByText('예약')).toBeNull();
  });

  // 누르기와 aria-pressed 는 바깥 버튼이 갖는다. 이 부품이 버튼을 그리면 <button> 안에
  // <button> 이 생겨 DOM 중첩 경고와 이중 낭독이 난다.
  it('누를 수 있는 요소를 그리지 않는다', () => {
    const { container } = render(<ReservationCard {...props} />);

    expect(container.querySelectorAll('button, a, input')).toHaveLength(0);
  });

  it('고른 표시의 원은 낭독하지 않는다', () => {
    const { container } = render(<ReservationCard {...props} />);

    expect(container.querySelector('.choice-mark')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('미출석은 danger, 출석은 success, 나머지는 neutral 색이다', () => {
    expect(reservationStateTone('미출석')).toBe('danger');
    expect(reservationStateTone('출석')).toBe('success');
    expect(reservationStateTone('예약')).toBe('neutral');
    expect(reservationStateTone('이용 중')).toBe('neutral');
    expect(reservationStateTone('처리됨')).toBe('neutral');
  });
});
