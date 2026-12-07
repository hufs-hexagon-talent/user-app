// 문의 폼의 예약 목록·예약 카드·문의 내역 목록이 쓰는 표시 규칙(라벨·포맷·정렬).
// 화면 로직은 여기에만 두고 컴포넌트는 그리기만 한다.

// 출석 상태 라벨. NOT_VISITED 는 시작 전 "예약", 시작 후 종료까지 "이용 중" 으로 표시한다.
// 서버의 노쇼 판정이 종료 시각 경과(reservationEndTime < now)이고 체크인도 종료
// 시각까지 가능하므로, 종료 시각이 지난 뒤에만 "미출석" 으로 표시한다.
// 내일 예약에 "미출석" 이 붙으면 차단된 학생이 노쇼로 오독한다. /check 표도 이 함수를 쓴다.
export const reservationStateLabel = (reservation, now = new Date()) => {
  const state = reservation?.reservationState;
  if (state === 'VISITED') return '출석';
  if (state === 'NOT_VISITED') {
    if (new Date(reservation.reservationEndTime) < now) return '미출석';
    // 시작 시각부터 종료 시각까지는 아직 체크인할 수 있는 시간이다.
    if (new Date(reservation.reservationStartTime) <= now) return '이용 중';
    return '예약';
  }
  return '처리됨';
};

// 호실 현지 시각을 사용해 예약 선택 목록과 출석 기록의 날짜 경계를 맞춘다.
const kst = 'Asia/Seoul';
const isoDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: kst,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const clock = new Intl.DateTimeFormat('ko-KR', {
  timeZone: kst,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const shortDay = new Intl.DateTimeFormat('ko-KR', {
  timeZone: kst,
  month: 'long',
  day: 'numeric',
  weekday: 'short',
});
const weekday = new Intl.DateTimeFormat('ko-KR', {
  timeZone: kst,
  weekday: 'short',
});

export function reservationTimes(reservation) {
  const start = new Date(reservation.reservationStartTime);
  const end = new Date(reservation.reservationEndTime);
  const nextDay = isoDay.format(start) !== isoDay.format(end);
  const endClock = clock.format(end);
  const midnight = nextDay && endClock === '00:00';
  return {
    day: isoDay.format(start),
    shortDay: shortDay.format(start),
    startClock: clock.format(start),
    endClock: midnight ? '24:00' : endClock,
  };
}

export const formatReservationTime = reservation => {
  const { day, startClock, endClock } = reservationTimes(reservation);
  return `${day} ${startClock}~${endClock}`;
};

export const formatRoom = reservation =>
  `${reservation.roomName}-${reservation.partitionNumber}`;

// 시작시각 내림차순. 서버(/reservations/me)는 정렬을 주지 않는다. 상한은 두지 않는다 —
// 목록은 처음 세 건과 "더 보기" 로 보이고 서버가 이미 전량을 준다.
export const sortReservationsLatestFirst = list => {
  if (!Array.isArray(list)) return [];
  return [...list].sort(
    (a, b) =>
      new Date(b.reservationStartTime) - new Date(a.reservationStartTime),
  );
};

// 문의에 연결된 예약의 한 줄 표시. 학생이 예약을 취소하면 행이 지워져 id 는 null 이 되고
// 스냅샷 문자열만 남는다(FK ON DELETE SET NULL). 목록 카드와 폼 스냅샷 카드가 같이 쓴다.
export const CANCELED_RESERVATION_SUFFIX = ' · 취소된 예약';

// 예전 서버는 자정을 넘는 끝을 '익일 HH:mm' 으로 적었다('2026-09-30 23:30~익일 01:30 306-2').
// 저장된 스냅샷은 그대로 남아 있으므로 보일 때 지금 표기('23:30~01:30')로 맞춘다.
export const normalizeReservationSummary = summary =>
  summary.replace('~익일 ', '~');

export const linkedReservationLabel = inquiry => {
  if (!inquiry?.reservationSummary) return null;
  const summary = normalizeReservationSummary(inquiry.reservationSummary);
  return inquiry.reservationId == null
    ? `${summary}${CANCELED_RESERVATION_SUFFIX}`
    : summary;
};

// 출석 이의 대상. 서버의 노쇼 판정(종료 시각 경과)과 같은 경계이고, 제한이 풀리며 PROCESSED 로
// 바뀐 예약도 대상이다 — 그 예약이 기본 필터에서 사라지면 제한이 풀린 학생이 자기 건을 못 찾는다.
export const isDisputable = (reservation, now = new Date()) => {
  const state = reservation?.reservationState;
  if (state === 'PROCESSED') return true;
  return (
    state === 'NOT_VISITED' && new Date(reservation.reservationEndTime) < now
  );
};

// 문의 화면의 날짜는 모두 '26.11.16 (월)' 한 형식으로 쓴다. 연도를 늘 두 자리로 붙여서 올해와
// 지난해 예약이 같은 모양으로 보인다. 접근 이름에는 formatReservationTime(날짜 포함)을 그대로 쓴다.
const shortDate = (day, at) => {
  const [year, month, date] = day.split('-');
  return `${year.slice(2)}.${month}.${date} (${weekday.format(at)})`;
};

export const formatShortDate = value => {
  const at = new Date(value);
  return shortDate(isoDay.format(at), at);
};

// 예약 목록의 행과 고른 예약 한 줄. '26.11.16 (월) 11:30–12:00'.
export const formatReservationWhen = reservation => {
  const { startClock, endClock } = reservationTimes(reservation);
  return `${formatShortDate(reservation.reservationStartTime)} ${startClock}–${endClock}`;
};

// datetime-local 값('2026-12-06T14:30')은 학생 기기의 벽시계 시각이다. 시간대를 바꾸지 않고
// 글자 그대로 읽어 '26.12.06 (일) 14:30' 으로 쓴다.
export const formatLocalDateTime = value => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(value ?? '');
  if (!parts) return '';
  const [, year, month, date, time] = parts;
  const at = new Date(`${year}-${month}-${date}T12:00:00+09:00`);
  return `${shortDate(`${year}-${month}-${date}`, at)} ${time}`;
};

export const formatInquiryRoom = name => String(name).replace(/호$/, '') + '호';

// 수정 화면의 기존 연결 예약. 서버는 연결 당시의 스냅샷 문자열('2026-08-05 10:00~11:00 201-A')만
// 주므로 그 글자를 읽어 목록 행과 같은 모양(윗줄 날짜와 시간, 아랫줄 호실)으로 나눈다.
// 알려지지 않은 과거 형식은 when 에 원문을 담고 room 을 비운다.
export function inquiryBookingParts(inquiry) {
  const saved = linkedReservationLabel(inquiry);
  if (!saved) return null;
  const parts =
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})~(\d{2}:\d{2}) (\S+)-[^\s]+( · 취소된 예약)?$/.exec(
      saved,
    );
  if (!parts) return { when: saved, room: null };
  const [, day, start, end, room, canceled = ''] = parts;
  const date = new Date(day + 'T12:00:00+09:00');
  if (Number.isNaN(date.getTime()) || isoDay.format(date) !== day) {
    return { when: saved, room: null };
  }
  return {
    when: `${shortDate(day, date)} ${start}–${end}`,
    room: `${formatInquiryRoom(room)}${canceled}`,
  };
}

export const canOpenReservationQr = (reservation, now = Date.now()) =>
  reservation.reservationState === 'NOT_VISITED' &&
  new Date(reservation.reservationEndTime).getTime() >= now;

// 서버의 출석 가능 시간과 같은 기준이다. 시작 15분 전부터 종료 시각까지이고 양 끝을 포함한다.
export const CHECK_IN_EARLY_MS = 15 * 60 * 1000;

export const isCheckInOpen = (reservation, now = Date.now()) => {
  const start = new Date(reservation.reservationStartTime).getTime();
  const end = new Date(reservation.reservationEndTime).getTime();
  return start - CHECK_IN_EARLY_MS <= now && now <= end;
};
