import { qrCandidates, qrRows, qrTarget } from './qrTarget';
import { isCheckInOpen } from '../inquiry/reservationView';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 7, 4, 0, 0);
const booking = (reservationId, startMin, endMin, state = 'NOT_VISITED') => ({
  reservationId,
  roomName: '306',
  partitionNumber: '1',
  reservationStartTime: new Date(T0 + startMin * MIN).toISOString(),
  reservationEndTime: new Date(T0 + endMin * MIN).toISOString(),
  reservationState: state,
});

describe('출석 가능 시간', () => {
  it('시작 15분 전부터 종료 시각까지이고 양 끝을 포함한다', () => {
    const row = booking(1, 15, 60);
    expect(isCheckInOpen(row, T0 - 1)).toBe(false);
    expect(isCheckInOpen(row, T0)).toBe(true);
    expect(isCheckInOpen(row, T0 + 60 * MIN)).toBe(true);
    expect(isCheckInOpen(row, T0 + 60 * MIN + 1)).toBe(false);
  });
});

describe('QR 이 가리킬 예약', () => {
  // 13:00~17:00 과 17:00~22:00 연속 예약. 16:45 부터 17:00 까지는 두 예약 모두 출석할 수 있다.
  const first = booking(1, -180, 60);
  const second = booking(2, 60, 360);
  const rows = [second, first, booking(3, -300, -180, 'VISITED')];

  it('16:30 에는 앞 예약을 가리키고 앞 예약만 출석된다고 보여 준다', () => {
    const now = T0 + 30 * MIN;
    const candidates = qrCandidates(rows, [], now);
    const target = qrTarget(candidates, null);
    expect(target.reservationId).toBe(1);
    expect(qrRows(candidates, target, now)).toEqual([
      { reservation: first, open: true },
    ]);
  });

  it('16:50 에는 앞 예약을 가리키고 두 예약이 함께 출석된다고 보여 준다', () => {
    const now = T0 + 50 * MIN;
    const candidates = qrCandidates(rows, [], now);
    const target = qrTarget(candidates, null);
    expect(target.reservationId).toBe(1);
    expect(qrRows(candidates, target, now).map(r => r.open)).toEqual([
      true,
      true,
    ]);
  });

  it('17:01 에는 뒤 예약을 가리킨다', () => {
    const now = T0 + 61 * MIN;
    const target = qrTarget(qrCandidates(rows, [], now), null);
    expect(target.reservationId).toBe(2);
  });

  it('서버가 거절한 예약은 고르지 않는다', () => {
    const now = T0 + 50 * MIN;
    expect(qrTarget(qrCandidates(rows, ['1'], now), null).reservationId).toBe(2);
  });

  it('주소의 예약 번호가 열 수 없는 예약이면 고르지 않는다', () => {
    const now = T0 + 50 * MIN;
    expect(qrTarget(qrCandidates(rows, [], now), '3')).toBeUndefined();
    expect(qrTarget(qrCandidates(rows, [], now), '2').reservationId).toBe(2);
  });
});
