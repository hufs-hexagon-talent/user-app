import { canOpenReservationQr, isCheckInOpen } from '../inquiry/reservationView';

const byStart = (a, b) =>
  new Date(a.reservationStartTime) - new Date(b.reservationStartTime) ||
  a.reservationId - b.reservationId;

// QR 을 열 수 있는 예약(미출석이고 아직 끝나지 않은 예약)을 시작 순서로 고른다.
// 서버가 QR 발급을 거절한 예약은 내 예약 목록이 열 수 있는 예약으로 알고 있어도 뺀다.
export const qrCandidates = (rows, refused, now) =>
  (rows ?? [])
    .filter(
      row =>
        canOpenReservationQr(row, now) &&
        !refused.includes(String(row.reservationId)),
    )
    .sort(byStart);

// QR 이 가리킬 예약. 주소에 예약 번호가 없으면 시작이 가장 이른 예약을 고른다.
// 출석 가능 시간이 열린 예약은 아직 열리지 않은 예약보다 항상 먼저 시작하므로,
// 열린 예약이 있으면 그 가운데 가장 이른 예약이 되고 없으면 다음 예약이 된다.
export const qrTarget = (candidates, requestedId) =>
  requestedId === null
    ? candidates[0]
    : candidates.find(row => String(row.reservationId) === requestedId);

// QR 위에 보여 줄 예약. 서버는 QR 로 학생을 확인하고, 찍힌 시각에 그 호실에서 출석 가능한
// 그 학생의 미출석 예약을 모두 출석 처리한다. 그래서 지금 출석 가능 시간이 열린 예약을 모두
// 보여 주고, QR 이 가리키는 예약이 아직 열리지 않았으면 그 예약도 함께 보여 준다.
export const qrRows = (candidates, target, now) =>
  candidates
    .filter(
      row =>
        isCheckInOpen(row, now) || row.reservationId === target.reservationId,
    )
    .map(row => ({ reservation: row, open: isCheckInOpen(row, now) }));
