import React from 'react';
import { colors, radius, shadow, space, typography } from '@studyroom/design';

import { formatRoom, reservationTimes } from '../pages/inquiry/reservationView';

// 예약 하나를 카드 한 장으로 보여 준다. 왼쪽은 호실(306-1), 오른쪽은 날짜와 이용 시각이고 가운데를 세로
// 선으로 나눈다. 문의 작성의 예약 표시(ReservationCallout)처럼 호실과 시각을 크게, 날짜를 작게 적는다.
// note 는 그 예약에 붙는 짧은 안내 한 줄이고 카드 아래쪽에 선으로 나눠 둔다.
const level = name => {
  const { fontSize, lineHeight, fontWeight, letterSpacing } =
    typography.levels[name];
  return { fontSize, lineHeight, fontWeight, letterSpacing, margin: 0 };
};
const numbers = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

const ReservationSummary = ({ reservation, note }) => {
  const { shortDay, startClock, endClock } = reservationTimes(reservation);
  return (
    <div
      style={{
        background: colors.surface.card,
        border: `1px solid ${colors.border.default}`,
        borderRadius: radius.card,
        boxShadow: shadow.card,
        overflow: 'hidden',
        textAlign: 'left',
      }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto 1px minmax(0, 1fr)',
          columnGap: space.inCard,
          alignItems: 'center',
          padding: space.inCard,
        }}>
        <div>
          <p style={{ ...level('label'), color: colors.text.tertiary }}>호실</p>
          <p
            style={{
              ...level('title'),
              ...numbers,
              color: colors.text.primary,
            }}>
            {formatRoom(reservation)}
          </p>
        </div>
        <span
          aria-hidden="true"
          style={{ alignSelf: 'stretch', background: colors.border.subtle }}
        />
        <div>
          <p style={{ ...level('meta'), color: colors.text.secondary }}>
            {shortDay}
          </p>
          <p
            style={{
              ...level('heading'),
              ...numbers,
              color: colors.text.primary,
            }}>
            <time dateTime={reservation.reservationStartTime}>
              {startClock}
            </time>
            {' – '}
            <time dateTime={reservation.reservationEndTime}>{endClock}</time>
          </p>
        </div>
      </div>
      {note && (
        <p
          style={{
            ...level('meta'),
            color: colors.text.secondary,
            borderTop: `1px solid ${colors.border.subtle}`,
            padding: `${space.controlGap} ${space.inCard}`,
          }}>
          {note}
        </p>
      )}
    </div>
  );
};

export default ReservationSummary;
