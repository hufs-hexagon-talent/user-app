import React from 'react';

import { reservationTimes } from './reservationView';

export default function ReservationCallout({ reservation, category, action }) {
  const { shortDay, startClock, endClock } = reservationTimes(reservation);
  return (
    <div className="reservation-callout" role="group" aria-label="선택한 예약">
      <span className="reservation-kind">{category || '선택한 예약'}</span>
      <div className="reservation-identifiers">
        <strong>
          {String(reservation.roomName).replace(/호$/, '')}
          <span className="room-suffix">호</span>
        </strong>
        <div className="reservation-when">
          <span>{shortDay}</span>
          <span>
            <time dateTime={reservation.reservationStartTime}>
              {startClock}
            </time>
            –<time dateTime={reservation.reservationEndTime}>{endClock}</time>
          </span>
        </div>
      </div>
      <div className="reservation-actions">{action}</div>
    </div>
  );
}
