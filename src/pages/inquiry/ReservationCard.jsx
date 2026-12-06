import React from 'react';

// 예약 상태 글자의 색(StatusText 명세). 미출석 danger, 출석 success, 나머지(예약, 이용 중,
// 처리됨)는 neutral 이다. 문의 폼은 MUI 테마 밖이라 색은 inquiry-form.css 의 .choice-state 가 준다.
export const reservationStateTone = state => {
  if (state === '미출석') return 'danger';
  if (state === '출석') return 'success';
  return 'neutral';
};

// 예약 목록 한 행의 내용. 윗줄은 날짜와 시간, 아랫줄은 호실, 오른쪽은 상태 글자다.
// 누르기와 aria-pressed 는 바깥 버튼(.choice-row)이 갖고, 이 부품은 버튼 안에 들어가므로
// 누를 수 있는 요소를 그리지 않는다. 고른 표시(채운 원, 바탕색)는 CSS 가 바깥 버튼의
// aria-pressed 를 보고 그린다. 원의 모양이 바뀌므로 색을 구별하지 못해도 고른 행을 알 수 있다.
// 접힌 단계의 고른 예약 한 줄은 누르는 행이 아니므로 원을 끈다(showMark={false}).
const ReservationCard = ({ when, room, state, showMark = true }) => (
  <>
    {showMark && <span className="choice-mark" aria-hidden="true" />}
    <span className="choice-main">
      <span className="choice-line">{when}</span>
      <span className="choice-sub">{room}</span>
    </span>
    {state && (
      <span className={`choice-state is-${reservationStateTone(state)}`}>
        {state}
      </span>
    )}
  </>
);

export default ReservationCard;
