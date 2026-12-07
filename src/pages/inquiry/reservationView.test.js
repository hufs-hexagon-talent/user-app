import {
  CANCELED_RESERVATION_SUFFIX,
  formatLocalDateTime,
  formatReservationTime,
  formatReservationWhen,
  formatRoom,
  formatShortDate,
  inquiryBookingParts,
  isDisputable,
  linkedReservationLabel,
  normalizeReservationSummary,
  reservationStateLabel,
  sortReservationsLatestFirst,
} from './reservationView';

const reservation = (over = {}) => ({
  reservationId: 1,
  roomName: '201',
  partitionNumber: 'A',
  reservationStartTime: '2026-09-05T10:00:00',
  reservationEndTime: '2026-09-05T11:00:00',
  reservationState: 'NOT_VISITED',
  ...over,
});

describe('reservationStateLabel', () => {
  const now = new Date('2026-09-05T10:30:00');

  it('VISITED 는 출석, PROCESSED 와 미지값은 처리됨', () => {
    expect(
      reservationStateLabel(reservation({ reservationState: 'VISITED' }), now),
    ).toBe('출석');
    expect(
      reservationStateLabel(
        reservation({ reservationState: 'PROCESSED' }),
        now,
      ),
    ).toBe('처리됨');
    expect(
      reservationStateLabel(reservation({ reservationState: 'WHATEVER' }), now),
    ).toBe('처리됨');
  });

  // 서버의 노쇼 판정은 종료 시각 경과다. 진행 중(종료 전)인 예약은 아직 체크인할 수 있다.
  it('NOT_VISITED 는 종료 시각이 지났을 때만 미출석, 시작 전이면 예약', () => {
    expect(
      reservationStateLabel(
        reservation({
          reservationStartTime: '2026-09-04T10:00:00',
          reservationEndTime: '2026-09-04T11:00:00',
        }),
        now,
      ),
    ).toBe('미출석');
    expect(
      reservationStateLabel(
        reservation({
          reservationStartTime: '2026-09-06T10:00:00',
          reservationEndTime: '2026-09-06T11:00:00',
        }),
        now,
      ),
    ).toBe('예약');
  });
});

describe('reservationStateLabel 이용 중', () => {
  // 시작은 지났고 종료는 안 지난 NOT_VISITED. "예약" 도 "미출석" 도 아니다.
  it('NOT_VISITED 가 진행 중이면 이용 중', () => {
    const now = new Date('2026-09-05T10:30:00');
    expect(reservationStateLabel(reservation(), now)).toBe('이용 중');
    expect(
      reservationStateLabel(reservation(), new Date('2026-09-05T09:00:00')),
    ).toBe('예약');
  });
});

describe('isDisputable', () => {
  const now = new Date('2026-09-05T10:30:00');

  // 출석 이의 대상: 종료가 지난 미출석, 그리고 제한이 풀리며 처리된 예약.
  it('종료가 지난 NOT_VISITED 와 PROCESSED 만 참', () => {
    expect(isDisputable(reservation(), now)).toBe(false);
    expect(
      isDisputable(
        reservation({
          reservationStartTime: '2026-09-04T10:00:00',
          reservationEndTime: '2026-09-04T11:00:00',
        }),
        now,
      ),
    ).toBe(true);
    expect(
      isDisputable(reservation({ reservationState: 'PROCESSED' }), now),
    ).toBe(true);
    expect(
      isDisputable(
        reservation({
          reservationState: 'VISITED',
          reservationStartTime: '2026-09-04T10:00:00',
          reservationEndTime: '2026-09-04T11:00:00',
        }),
        now,
      ),
    ).toBe(false);
  });
});

describe('문의 화면 날짜 표기', () => {
  it('날짜는 두 자리 연도와 요일로 쓴다', () => {
    expect(formatShortDate('2026-09-05T10:00:00')).toBe('26.09.05 (토)');
    expect(formatShortDate('2025-05-24T17:00:00+09:00')).toBe('25.05.24 (토)');
  });

  it('예약 행은 날짜 뒤에 시작과 끝 시각을 붙인다', () => {
    expect(formatReservationWhen(reservation())).toBe(
      '26.09.05 (토) 10:00–11:00',
    );
  });

  it('발생 시각 입력값은 시간대를 바꾸지 않고 글자 그대로 읽는다', () => {
    expect(formatLocalDateTime('2026-12-06T14:30')).toBe('26.12.06 (일) 14:30');
    expect(formatLocalDateTime('')).toBe('');
    expect(formatLocalDateTime(null)).toBe('');
  });

  it('기존 연결 스냅샷을 날짜와 호실 두 줄로 나눈다', () => {
    expect(
      inquiryBookingParts({
        reservationId: 10,
        reservationSummary: '2026-08-05 10:00~11:00 201-A',
      }),
    ).toEqual({ when: '26.08.05 (수) 10:00–11:00', room: '201호' });
    expect(
      inquiryBookingParts({
        reservationId: null,
        reservationSummary: '2026-08-05 10:00~11:00 201-A',
      }),
    ).toEqual({
      when: '26.08.05 (수) 10:00–11:00',
      room: `201호${CANCELED_RESERVATION_SUFFIX}`,
    });
  });

  it('모르는 형식의 스냅샷은 원문을 남기고, 스냅샷이 없으면 null 이다', () => {
    expect(
      inquiryBookingParts({ reservationId: 10, reservationSummary: '옛 형식' }),
    ).toEqual({ when: '옛 형식', room: null });
    expect(
      inquiryBookingParts({ reservationId: 10, reservationSummary: null }),
    ).toBeNull();
  });
});

describe('formatReservationTime / formatRoom', () => {
  // 서버 스냅샷(reservationSummary)과 같은 포맷이어야 수정 모드에서 두 값이 한 자리에 나란히 놓인다.
  it('연도를 포함한 시작~끝 시각을 만든다', () => {
    expect(formatReservationTime(reservation())).toBe('2026-09-05 10:00~11:00');
  });

  it('호실-분번을 만든다', () => {
    expect(formatRoom(reservation())).toBe('201-A');
  });
});

describe('sortReservationsLatestFirst', () => {
  it('startTime 내림차순으로 정렬한 새 배열을 돌려준다', () => {
    const list = [
      reservation({
        reservationId: 2,
        reservationStartTime: '2026-09-06T00:00:00',
      }),
      reservation({
        reservationId: 1,
        reservationStartTime: '2026-09-01T00:00:00',
      }),
      reservation({
        reservationId: 3,
        reservationStartTime: '2026-09-03T00:00:00',
      }),
    ];

    const result = sortReservationsLatestFirst(list);

    expect(result.map(r => r.reservationId)).toEqual([2, 3, 1]);
    expect(list.map(r => r.reservationId)).toEqual([2, 1, 3]);
  });

  it('상한 없이 전량을 돌려준다', () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      reservation({
        reservationId: i + 1,
        reservationStartTime: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00`,
      }),
    );

    expect(sortReservationsLatestFirst(many)).toHaveLength(25);
  });

  it('목록이 없으면 빈 배열', () => {
    expect(sortReservationsLatestFirst(undefined)).toEqual([]);
    expect(sortReservationsLatestFirst([])).toEqual([]);
  });
});

describe('linkedReservationLabel', () => {
  it('스냅샷이 없으면 null', () => {
    expect(
      linkedReservationLabel({ reservationId: null, reservationSummary: null }),
    ).toBeNull();
  });

  it('예약이 살아 있으면 스냅샷 그대로', () => {
    expect(
      linkedReservationLabel({
        reservationId: 10,
        reservationSummary: '2026-08-30 10:00~11:00 201-A',
      }),
    ).toBe('2026-08-30 10:00~11:00 201-A');
  });

  // 학생이 예약을 취소하면 행이 지워져 id 가 null 이 되고 스냅샷 문자열만 남는다.
  it('예약이 지워졌으면 취소된 예약 접미어를 붙인다', () => {
    expect(CANCELED_RESERVATION_SUFFIX).toBe(' · 취소된 예약');
    expect(
      linkedReservationLabel({
        reservationId: null,
        reservationSummary: '2026-08-30 10:00~11:00 201-A',
      }),
    ).toBe('2026-08-30 10:00~11:00 201-A · 취소된 예약');
  });

  // 예전 서버는 자정을 넘는 끝을 '익일 HH:mm' 으로 남겼다. 지금 표기로 맞춰 보여 준다.
  it('옛 스냅샷의 익일은 지우고 지금 스냅샷은 그대로 둔다', () => {
    expect(
      linkedReservationLabel({
        reservationId: 7,
        reservationSummary: '2026-09-30 23:30~익일 01:30 306-2',
      }),
    ).toBe('2026-09-30 23:30~01:30 306-2');
    expect(
      linkedReservationLabel({
        reservationId: null,
        reservationSummary: '2026-09-30 23:30~익일 01:30 306-2',
      }),
    ).toBe('2026-09-30 23:30~01:30 306-2 · 취소된 예약');
    expect(
      linkedReservationLabel({
        reservationId: 7,
        reservationSummary: '2026-09-30 23:30~01:30 306-2',
      }),
    ).toBe('2026-09-30 23:30~01:30 306-2');
    expect(normalizeReservationSummary('2026-10-20 23:30~24:00 306-1')).toBe(
      '2026-10-20 23:30~24:00 306-1',
    );
  });
});

describe('자정 표기', () => {
  const midnightEnd = reservation({
    reservationStartTime: '2026-10-20T23:30:00+09:00',
    reservationEndTime: '2026-10-21T00:00:00+09:00',
  });
  const nextDayEnd = reservation({
    reservationStartTime: '2026-10-20T23:00:00+09:00',
    reservationEndTime: '2026-10-21T01:00:00+09:00',
  });

  // 서버 스냅샷(ReservationTimeLabel)과 같은 모양이어야 수정 모드에서 두 값이 나란히 놓인다
  it('날짜는 시작일이고 끝은 24:00 이거나 익일 없는 HH:mm 이다', () => {
    expect(formatReservationTime(midnightEnd)).toBe('2026-10-20 23:30~24:00');
    expect(formatReservationTime(nextDayEnd)).toBe('2026-10-20 23:00~01:00');
    expect(formatReservationTime(nextDayEnd)).not.toMatch(/익일|전날/);
  });

  // 예약 행도 날짜는 시작일이고 끝은 같은 표기다
  it('예약 행의 시각도 같은 표기다', () => {
    expect(formatReservationWhen(midnightEnd)).toBe(
      '26.10.20 (화) 23:30–24:00',
    );
    expect(formatReservationWhen(nextDayEnd)).toBe('26.10.20 (화) 23:00–01:00');
    expect(formatReservationWhen(nextDayEnd)).not.toMatch(/익일|전날/);
  });
});
