import React, { useEffect, useRef, useState } from 'react';

import BooEmptyState from '../../components/BooEmptyState';

import { retryState } from './inquiryView';
import ReservationCard from './ReservationCard';
import {
  formatInquiryRoom,
  formatReservationTime,
  formatReservationWhen,
  isDisputable,
  reservationStateLabel,
  sortReservationsLatestFirst,
} from './reservationView';

export const PICKER_LOADING_MESSAGE = '예약을 불러오는 중입니다.';
export const PICKER_ERROR_MESSAGE = '예약을 불러오지 못했습니다.';
export const PICKER_STALE_MESSAGE = '최신 상태를 못 받아왔습니다.';
export const PICKER_EMPTY_MESSAGE = '예약 내역이 없습니다.';
export const PICKER_NO_DISPUTABLE_MESSAGE =
  '미출석으로 표시된 예약이 없습니다.';
// 문의 폼 안에 바로 펼치는 목록이라 처음에는 최근 세 건만 보인다. 나머지는 "더 보기" 로 연다.
export const INITIAL_LIMIT = 3;
export const MORE_STEP = 6;

// 문의 폼의 "관련 예약" 목록. 예전에는 버튼을 눌러야 열리는 창 안에 있었다. 학생이 창을 열지
// 않고 내용부터 쓰는 일이 많아 폼 안에 바로 펼친다. 폼은 이 목록이 보일 때만 마운트한다.
// 분기 순서가 중요하다: 목록이 있으면 isError 여도 목록을 그린다. react-query v5 는 재조회가
// 실패하면 data 를 유지한 채 status 만 error 로 바꾸고 다음 성공 전까지 error 로 눌러앉는다 —
// 오류를 먼저 보면 손에 쥔 캐시를 버려 오프라인에서 출석 이의 접수가 막힌다.
// 좁히기(필터 칩)는 두지 않는다. 목록 길이는 처음 세 건 + "더 보기" 가 잡는다. 출석 이의에서는
// 미출석 예약을 위로 올린다. 구획 제목은 두지 않는다 — 상태 글자(미출석)가 이미 같은 말을 한다.
const ReservationPicker = ({
  onPick,
  selectedId,
  reservations,
  isPending,
  isError,
  isFetching = false,
  isPaused = false,
  refetch,
  category,
  focusFirstCard = false,
}) => {
  const retry = retryState({ isFetching, isPaused });
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  // "더 보기" 는 마지막 클릭에서 자기 자신을 언마운트한다(hiddenCount 가 0 이 된다). 그대로 두면
  // 포커스가 <body> 로 떨어져 다음 Tab 이 문서 처음부터 시작한다 — 새로 드러난 첫 카드로 옮긴다.
  // "예약 변경" 으로 목록을 다시 연 경우에도 첫 카드로 옮긴다(누른 버튼이 사라지므로).
  // 옮길 카드가 없으면(불러오는 중·실패·빈 목록) 바로 포기한다. 남겨 두면 나중에 카드가 생길 때
  // 학생이 내용을 쓰던 입력칸에서 포커스를 빼앗는다.
  const [focusCardIndex, setFocusCardIndex] = useState(
    focusFirstCard ? 0 : null,
  );
  const focusCardRef = useRef(null);
  useEffect(() => {
    if (focusCardIndex == null) return;
    focusCardRef.current?.focus();
    setFocusCardIndex(null);
  });
  // 목록이 보일 때마다 한 번 다시 읽는다 — 예약 직후·키오스크 출석 직후의 상태를 반영한다.
  // 캐시가 있으면 그 목록을 먼저 보여 주고 응답이 오면 바뀐다.
  useEffect(() => {
    refetch();
  }, [refetch]);

  const list = sortReservationsLatestFirst(reservations);
  const disputable = list.filter(r => isDisputable(r));
  // 판정을 한 번만 하고 id 로 나눈다. isDisputable 은 now 를 기본값으로 받으므로 렌더 중에
  // 여러 번 부르면 종료 시각 경계에 걸친 예약이 두 구획 사이에서 흔들릴 수 있다.
  const disputableIds = new Set(disputable.map(r => r.reservationId));
  // 출석 이의는 학생이 찾는 예약이 사실상 정해져 있다. 필터로 숨기는 대신 맨 위로 올린다 —
  // 숨기면 "내 예약이 없어졌다" 오독이 생기고, 기본 필터가 언제 뒤집히는지 학생이 알 수 없다.
  const disputableFirst = category === 'ATTENDANCE' && disputable.length > 0;
  const ordered = disputableFirst
    ? [...disputable, ...list.filter(r => !disputableIds.has(r.reservationId))]
    : list;
  // 선택된 항목이 잘린 범위 밖이면 그 항목까지 펼쳐서 연다.
  const selectedIndex = ordered.findIndex(r => r.reservationId === selectedId);
  const effectiveLimit = Math.max(limit, selectedIndex + 1);
  const visible = ordered.slice(0, effectiveLimit);
  const hiddenCount = ordered.length - visible.length;

  const renderRow = (reservation, index) => {
    const room = formatInquiryRoom(reservation.roomName);
    const state = reservationStateLabel(reservation);
    return (
      <li key={reservation.reservationId}>
        <button
          type="button"
          ref={index === focusCardIndex ? focusCardRef : undefined}
          aria-pressed={reservation.reservationId === selectedId}
          // 화면의 날짜는 '26.11.16 (월)' 이지만 낭독은 연도까지 읽히는 형식으로 둔다.
          aria-label={`${formatReservationTime(reservation)} ${room} ${state}`}
          onClick={() => onPick(reservation)}
          className="choice-row">
          <ReservationCard
            when={formatReservationWhen(reservation)}
            room={room}
            state={state}
          />
        </button>
      </li>
    );
  };

  if (isPending) {
    return <p className="choice-note">{PICKER_LOADING_MESSAGE}</p>;
  }
  if (list.length > 0) {
    const noDisputable = disputable.length === 0 && category === 'ATTENDANCE';
    return (
      <div>
        {isError && (
          <div role="status" aria-live="polite" className="choice-stale">
            <span>{PICKER_STALE_MESSAGE}</span>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={retry.disabled}
              className="choice-link">
              {retry.label}
            </button>
          </div>
        )}
        {/* 출석 이의인데 미출석 예약이 하나도 없으면 왜 위에 없는지 한 줄로 알린다. */}
        {noDisputable && (
          <p className="choice-note">{PICKER_NO_DISPUTABLE_MESSAGE}</p>
        )}
        {/* 위에 안내 줄이 없으면 첫 행은 카드 머리 바로 아래라 선을 긋지 않는다. */}
        <ul
          className={
            isError || noDisputable ? 'choice-list' : 'choice-list flush-top'
          }>
          {visible.map(renderRow)}
        </ul>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => {
              // 화면에 실제 적용된 개수(effectiveLimit)를 기준으로 늘린다. limit 만 올리면
              // 선택 항목까지 펼쳐진 상태에서는 첫 클릭이 아무것도 늘리지 못한다.
              setLimit(effectiveLimit + MORE_STEP);
              setFocusCardIndex(effectiveLimit);
            }}
            className="choice-more">
            더 보기
          </button>
        )}
      </div>
    );
  }
  if (isError) {
    return (
      <div className="panel-notice">
        <span>{PICKER_ERROR_MESSAGE}</span>
        <button type="button" onClick={() => refetch()} className="choice-link">
          다시 시도
        </button>
      </div>
    );
  }
  // 출석 이의는 예약이 없으면 더 진행할 수 없어 그림과 함께 크게 알린다. 기타와 시설은
  // 바로 아래 "예약과 관계없음" 을 고르면 되므로 한 줄만 둔다.
  if (category !== 'ATTENDANCE') {
    return <p className="choice-note">{PICKER_EMPTY_MESSAGE}</p>;
  }
  return (
    <BooEmptyState
      variant="compact"
      illustration="reservation"
      title={PICKER_EMPTY_MESSAGE}
    />
  );
};

export default ReservationPicker;
