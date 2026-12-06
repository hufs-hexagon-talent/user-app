import React, { useEffect, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { Check, ChevronDown } from 'lucide-react';

import './inquiry-form.css';

import {
  useCreateInquiry,
  useMyInquiries,
  useUpdateInquiry,
} from '../../api/inquiry.api';
import { useUserReservation } from '../../api/reservation.api';
import { useInquiryRooms } from '../../api/room.api';
import { useCustomSnackbars } from '../../components/snackbar/SnackBar';

import AttendanceProcess from './AttendanceProcess';
import { inquiryErrorMessage } from './inquiryErrorMessage';
import { CATEGORY_LABELS } from './inquiryLabels';
import { occurredAtProblem, toDateTimeLocal, toInstant } from './occurredAt';
import ReservationCallout from './ReservationCallout';
import ReservationPicker from './ReservationPicker';
import { formatInquiryRoom, inquiryBookingSummary } from './reservationView';

const CONTENT_MAX_LENGTH = 1000;
const CATEGORY_OPTIONS = Object.keys(CATEGORY_LABELS);

// 서버에 연결 해제가 없다(수정의 reservationId null = 기존 연결 유지). 접수에서는 "선택 해제"
// 를 배웠는데 수정에서 사라지면 버튼을 찾아 헤매므로, 제약을 화면에 적는다.
export const LINKED_RESERVATION_HINT =
  '연결한 예약은 다른 예약으로 바꿀 수만 있습니다';
export const ROOMS_LOADING_MESSAGE = '방 목록을 불러오는 중입니다.';
export const ROOMS_UNAVAILABLE_MESSAGE =
  '방 목록을 불러오지 못했습니다. 내용에 방 번호를 적어 주세요.';
export const DEEP_LINK_PENDING_MESSAGE = '예약을 확인하는 중입니다.';
export const DEEP_LINK_MISSING_MESSAGE =
  '링크로 받은 예약을 찾지 못했습니다. 아래에서 골라 주세요.';
export const DEEP_LINK_ERROR_MESSAGE = '예약을 불러오지 못했습니다.';
export const EDIT_LOADING_MESSAGE = '문의를 불러오는 중입니다.';
export const OCCURRED_AT_HINT = '시간을 모르면 비워 두세요.';
export const NO_RESERVATION_LABEL = '예약과 관계없음';

// Tailwind 는 소스를 정적으로 스캔한다 — 클래스 문자열은 조립하지 않고 완결된 리터럴로 둔다.
const fieldClass =
  'w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]';
const outlineButtonClass =
  'min-h-[44px] rounded-md border border-[#002D56] bg-white px-4 py-2 text-sm font-semibold text-[#002D56] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]';
// 글자만 있는 보조 버튼이라 높이가 ~20px 이었다. 예약 카드와 같은 44px 탭 영역을 준다.
const linkButtonClass =
  'inline-flex min-h-[44px] items-center px-2 text-sm text-[#002D56] hover:underline focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]';
// 방 세그먼트. radio 는 sr-only 라 포커스 링은 label 에 그린다. 선택은 테두리 외에 체크 아이콘으로도
// 표시한다 — 포커스 링과 선택 테두리가 둘 다 남색이라 색·두께만으로는 가르기 어렵다.
const segmentClass =
  'flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-md border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#002D56]';
const segmentSelectedClass =
  'flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-md border border-[#002D56] bg-white px-5 text-sm font-semibold text-[#002D56] shadow-[0_0_0_1.5px_#002D56] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#002D56]';

const parseCategory = value =>
  CATEGORY_OPTIONS.includes(value) ? value : null;
const parseReservationId = value =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : null;

// CLIENT-001 은 errors[].field 로 어느 입력이 틀렸는지 알려준다.
const hasFieldError = (error, field) => {
  const errors = error?.response?.data?.errors;
  return Array.isArray(errors) && errors.some(item => item?.field === field);
};

const InquiryForm = ({ focusHeading }) => {
  const navigate = useNavigate();
  const headingRef = useRef(null);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = Boolean(id);
  // 딥링크(/check 표의 "문의" 링크)는 접수에서만 읽는다. 잘못된 값은 무시한다.
  const queryCategory = isEditMode
    ? null
    : parseCategory(searchParams.get('category'));
  const queryReservationId = isEditMode
    ? null
    : parseReservationId(searchParams.get('reservationId'));

  const { data: inquiries, isPending: isListPending } = useMyInquiries();
  const {
    data: reservations,
    isPending: isReservationsPending,
    isError: isReservationsError,
    isFetching: isReservationsFetching,
    isPaused: isReservationsPaused,
    refetch: refetchReservations,
  } = useUserReservation();
  const { mutateAsync: createInquiry, isPending: isCreating } =
    useCreateInquiry();
  const { mutateAsync: updateInquiry, isPending: isUpdating } =
    useUpdateInquiry();
  const { openSuccessSnackbar, openErrorSnackbar } = useCustomSnackbars();
  // isPending 은 다음 렌더에서야 true 가 되어 같은 tick 의 두 번째 클릭을 막지 못한다.
  // 실제 차단은 동기 래치가 한다.
  const submittingRef = useRef(false);

  const inquiry = isEditMode
    ? inquiries?.find(item => String(item.inquiryId) === id)
    : null;
  // 예약이 학생 취소로 지워져 id 가 null 이어도 스냅샷이 남아 있으면 연결로 본다 —
  // 서버(InquiryCommandService.updateMine)는 예약도 스냅샷도 없을 때만 거절한다.
  const existingLink =
    isEditMode &&
    (inquiry?.reservationId != null || inquiry?.reservationSummary != null);

  // 유형은 기본값이 없다 — 시설 고장을 신고하러 온 학생이 "관련 예약 필수" 를 먼저 만나면 안 된다.
  const [category, setCategory] = useState(queryCategory);
  const [content, setContent] = useState('');
  const [contentWasBlurred, setContentWasBlurred] = useState(false);
  // 목록에서 고른 예약 객체. id 만 두면 폼 안에 카드를 그릴 수 없다.
  const [pickedReservation, setPickedReservation] = useState(null);
  // 기타 문의에서 학생이 "예약과 관계없음" 을 눌렀는지. 예약을 고르거나 유형을 바꾸면 지운다.
  const [noReservation, setNoReservation] = useState(false);
  // 고른 예약·연결된 예약·"관계없음"·시설의 접힌 줄에서 목록을 다시 펼친 상태. 취소하면 접는다.
  const [isChangingReservation, setIsChangingReservation] = useState(false);
  const categoryRef = useRef(null);
  const moveToCategory = useRef(false);
  useEffect(() => {
    if (moveToCategory.current) {
      categoryRef.current?.focus();
      moveToCategory.current = false;
    }
  }, [category]);
  const [roomId, setRoomId] = useState(null);
  // datetime-local 값(로컬 벽시계). 빈 값 = 지정 안 함.
  const [occurredAt, setOccurredAt] = useState('');
  // 딥링크 상태: pending(목록 기다림) → found | missing | error. null 이면 딥링크 없음.
  const [deepLinkStatus, setDeepLinkStatus] = useState(
    queryReservationId != null ? 'pending' : null,
  );

  const {
    data: rooms,
    isPending: isRoomsPending,
    isError: isRoomsError,
    refetch: refetchRooms,
  } = useInquiryRooms({ enabled: category === 'FACILITY' });

  // 선택과 해제로 트리거가 교체되면 현재 예약 버튼으로 포커스를 옮긴다. 그 버튼이 없는
  // 상태(목록이 펼쳐져 있거나 확인 중 문구만 있을 때)면 "관련 예약" 영역으로 옮긴다.
  const primaryButtonRef = useRef(null);
  const reservationAreaRef = useRef(null);
  const [focusPrimary, setFocusPrimary] = useState(false);
  useEffect(() => {
    if (!focusPrimary) return;
    (primaryButtonRef.current ?? reservationAreaRef.current)?.focus();
    setFocusPrimary(false);
  }, [focusPrimary]);
  // 방 목록의 "다시 시도" 도 누르는 순간 안내 상자가 로딩 문구로 바뀌며 자기 자신을 지운다.
  // 항상 마운트돼 있는 방 fieldset 으로 포커스를 옮긴다.
  const roomsFieldsetRef = useRef(null);

  // 수정 모드 초기값: 캐시에서 찾은 문의로 문의당 한 번만 채운다. 포커스 재조회로 같은 문의의
  // 새 객체가 오면(관리자 답변 등) 참조가 바뀌는데, 그때마다 다시 채우면 고치던 내용이 서버 값으로
  // 되돌아간다. 기존 연결은 읽기 전용 스냅샷으로 따로 보여주므로 고른 예약은 비운다.
  const initializedInquiryId = useRef(null);
  useEffect(() => {
    if (!inquiry || initializedInquiryId.current === inquiry.inquiryId) return;
    initializedInquiryId.current = inquiry.inquiryId;
    setCategory(inquiry.category);
    setContent(inquiry.content ?? '');
    setPickedReservation(null);
    // 예약 없이 접수한 기타 문의는 "관계없음" 으로 연다. 목록을 다시 펼쳐 보이지 않는다.
    setNoReservation(
      inquiry.category === 'ETC' &&
        inquiry.reservationId == null &&
        inquiry.reservationSummary == null,
    );
    setRoomId(inquiry.roomId ?? null);
    setOccurredAt(toDateTimeLocal(inquiry.occurredAt));
  }, [inquiry]);

  // 수정 대상이 캐시에 없으면(직접 주소 접근·이미 삭제됨 등) 목록으로 돌려보낸다.
  useEffect(() => {
    if (!isEditMode || isListPending) return;
    if (!inquiry) navigate('/inquiry');
  }, [isEditMode, isListPending, inquiry, navigate]);

  // 딥링크: 목록이 로드된 뒤 한 번만 적용한다. isPending 이 최우선 — 로딩 중 find 실패를
  // "찾을 수 없음" 으로 보이면 주 흐름 전원이 오류 문구를 한 번 본다. 못 찾으면 목록을 펼쳐 학생이 고르게 한다.
  useEffect(() => {
    if (deepLinkStatus !== 'pending' || isReservationsPending) return;
    const found = Array.isArray(reservations)
      ? reservations.find(item => item.reservationId === queryReservationId)
      : null;
    if (found) {
      setPickedReservation(found);
      setDeepLinkStatus('found');
      return;
    }
    setDeepLinkStatus(
      !Array.isArray(reservations) && isReservationsError ? 'error' : 'missing',
    );
  }, [
    deepLinkStatus,
    isReservationsPending,
    isReservationsError,
    reservations,
    queryReservationId,
  ]);

  const changeCategory = next => {
    setCategory(next);
    // "관계없음" 은 기타에서만 고를 수 있으므로 유형을 바꾸면 지운다. 펼쳐 둔 목록도 접는다.
    setNoReservation(false);
    setIsChangingReservation(false);
    // 예약 영역은 시설에서도 보이므로 고른 예약은 남긴다. 방·발생 시각은 시설 밖에서 숨으므로
    // 제출되지 않게 비운다(서버도 정리하지만 이중 방어).
    if (next === 'FACILITY') return;
    setRoomId(null);
    setOccurredAt('');
  };

  const linkedLabel = existingLink ? inquiryBookingSummary(inquiry) : null;
  const isFacility = category === 'FACILITY';
  const isEtc = category === 'ETC';
  const reservationRequired = category === 'ATTENDANCE';
  const hasReservation = pickedReservation != null || existingLink;
  const contentValid = content.trim().length > 0;
  const occurredProblem = isFacility ? occurredAtProblem(occurredAt) : null;
  // 분기 순서가 중요하다: 목록이 손에 있으면 재조회가 실패해도 세그먼트를 그린다(예약 목록·문의 내역
  // 목록과 같은 순서). react-query v5 는 재조회 실패 시 data 를 유지한 채 isError 만 켜는데,
  // 그때 안내 상자까지 같이 뜨면 세그먼트가 눈앞에 있는데도 방 없이 제출이 열린다.
  const roomsReady = Array.isArray(rooms) && rooms.length > 0;
  const roomsUnavailable =
    !roomsReady && (isRoomsError || Array.isArray(rooms));

  let fieldsValid = false;
  if (category === 'ATTENDANCE') fieldsValid = hasReservation;
  else if (isFacility)
    fieldsValid =
      !isRoomsPending &&
      (roomId != null || roomsUnavailable) &&
      !occurredProblem;
  else if (category === 'ETC') fieldsValid = true;
  const canSubmit = Boolean(category) && contentValid && fieldsValid;

  // 문의 내용 입력칸은 앞 단계를 마친 뒤에 연다. 같이 열어 두면 학생이 예약을 건너뛰고 내용부터
  // 쓴다. 출석 이의는 예약, 시설은 방(목록을 못 받으면 내용에 방 번호를 적으라고 안내하므로 그때도
  // 연다), 기타는 예약이나 "관계없음" 이 앞 단계다. 발생 시각은 선택 항목이라 조건에 넣지 않는다.
  // 수정 화면과 예약이 담긴 링크로 온 접수는 처음부터 연다. 한 번 내용을 쓰기 시작했으면 유형을
  // 바꾸거나 서버가 고른 예약·방을 거절해 앞 단계가 다시 비어도 입력칸을 닫지 않는다 — 쓰던 글이
  // 눈앞에서 사라지면 안 된다. 그때 제출은 canSubmit 이 막는다.
  let stepDone = false;
  if (category === 'ATTENDANCE') stepDone = hasReservation;
  else if (isFacility)
    stepDone = !isRoomsPending && (roomId != null || roomsUnavailable);
  else if (isEtc) stepDone = hasReservation || noReservation;
  const showWriting =
    Boolean(category) &&
    (isEditMode ||
      queryReservationId != null ||
      stepDone ||
      content.length > 0);
  // 목록을 바로 펼치는 경우: 학생이 다시 고르려고 펼쳤거나, 출석 이의·기타에서 아직 아무것도
  // 정하지 않았을 때. 시설은 예약이 선택이라 접힌 줄로 시작한다.
  const listOpen =
    isChangingReservation ||
    (!pickedReservation && !existingLink && !noReservation && !isFacility);
  const selectedId =
    pickedReservation?.reservationId ?? inquiry?.reservationId ?? null;
  const isPending = isEditMode ? isUpdating : isCreating;

  const locked = isPending || submitted;
  const remaining = CONTENT_MAX_LENGTH - content.length;

  const handleSubmit = async () => {
    if (submittingRef.current || locked) return;
    if (!canSubmit) return;
    submittingRef.current = true;
    try {
      const payload = {
        category,
        content: content.trim(),
        // 유형과 상관없이 고른 예약을 싣는다. null 은 접수 "연결 없음", 수정 "유지".
        reservationId: pickedReservation
          ? pickedReservation.reservationId
          : null,
        // 시설 문의 상태를 통째로 보낸다(수정에서는 교체 — null 이면 지움).
        // 방 목록 실패 시 roomId 에는 수정 초기값(기존 방)이 그대로 남아 있다.
        roomId: isFacility ? roomId : null,
        occurredAt: isFacility ? toInstant(occurredAt) : null,
      };

      if (isEditMode) {
        await updateInquiry({ inquiryId: inquiry.inquiryId, ...payload });
        openSuccessSnackbar('문의를 수정했습니다.', 3000);
        navigate('/inquiry');
      } else {
        await createInquiry(payload);
        setSubmitted(true);
      }
    } catch (error) {
      const code = error?.response?.data?.code;
      const normalizedCode = typeof code === 'string' ? code.trim() : null;
      const message = inquiryErrorMessage(error);
      if (message) openErrorSnackbar(message, 3000);
      // 처리 완료된 문의는 더 이상 수정할 수 없다 — 목록으로 돌려보낸다.
      if (normalizedCode === 'INQUIRY-003') navigate('/inquiry');
      // 고른 예약이 그사이 사라졌다(취소·목록 갱신). 선택을 비우고 목록을 다시 읽어 같은
      // 실패를 되풀이하지 않게 한다. 문구는 inquiryErrorMessage 가 이미 낸다.
      if (normalizedCode === 'INQUIRY-002') {
        setPickedReservation(null);
        refetchReservations();
      }
      // 고른 방이 그사이 지워졌다. 문구가 "목록을 새로 고쳐 주세요" 라고 하니 화면도 그렇게 한다 —
      // 선택을 비우고 목록을 다시 읽지 않으면 같은 400 이 되풀이된다.
      if (normalizedCode === 'CLIENT-001' && hasFieldError(error, 'roomId')) {
        setRoomId(null);
        refetchRooms();
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const openPicker = () => setIsChangingReservation(true);
  const cancelChange = () => {
    setIsChangingReservation(false);
    setFocusPrimary(true);
  };
  const pickReservation = reservation => {
    setPickedReservation(reservation);
    setNoReservation(false);
    setIsChangingReservation(false);
    // 한 번 고르면 딥링크 안내는 역할을 다했다. 남겨 두면 나중에 선택을 해제했을 때
    // "아래에서 골라 주세요" 가 되살아난다.
    setDeepLinkStatus(null);
    setFocusPrimary(true);
  };
  const chooseNoReservation = () => {
    setPickedReservation(null);
    setNoReservation(true);
    setIsChangingReservation(false);
    setDeepLinkStatus(null);
    setFocusPrimary(true);
  };

  // 보조 버튼은 자기 자신을 지우므로 누른 뒤 포커스를 주 버튼으로 옮긴다.
  // 기타에서 연결을 해제하면 "관계없음" 으로 둔다 — 쓰던 내용 입력칸이 닫히지 않게 한다.
  const clearPicked = () => {
    setPickedReservation(null);
    if (isEtc && !existingLink) setNoReservation(true);
    setFocusPrimary(true);
  };

  if (isEditMode && isListPending) {
    return (
      <div className="inquiry-page px-4 sm:px-8 py-8 max-w-2xl mx-auto">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-bold text-2xl text-black mb-6">
          문의 수정
        </h1>
        <p className="py-16 text-center text-gray-500">
          {EDIT_LOADING_MESSAGE}
        </p>
      </div>
    );
  }

  // 딥링크로 고를 예약을 확인하는 중이거나 확인에 실패했으면 목록 대신 그 문구만 보인다
  // (목록도 같은 조회를 기다리거나 같은 실패를 보이므로 두 번 적지 않는다).
  const deepLinkBlocksList =
    deepLinkStatus === 'pending' || deepLinkStatus === 'error';

  const reservationArea = (
    <div
      ref={reservationAreaRef}
      tabIndex={-1}
      className="reservation-picker-empty rounded-md focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]"
      role="group"
      aria-label="관련 예약">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium text-gray-900">
          관련 예약
          <span
            id="reservation-requirement"
            className="text-xs font-normal text-gray-500">
            {reservationRequired ? '필수' : '선택'}
          </span>
        </h2>
        {isChangingReservation && (
          <button
            type="button"
            onClick={cancelChange}
            className={linkButtonClass}>
            취소
          </button>
        )}
      </div>
      {deepLinkStatus === 'pending' && (
        <p className="mb-2 text-sm text-gray-500">
          {DEEP_LINK_PENDING_MESSAGE}
        </p>
      )}
      {deepLinkStatus === 'missing' && (
        <p
          role="status"
          aria-live="polite"
          className="mb-2 text-sm text-gray-600 break-keep">
          {DEEP_LINK_MISSING_MESSAGE}
        </p>
      )}
      {deepLinkStatus === 'error' && (
        <p
          role="status"
          aria-live="polite"
          className="mb-2 text-sm text-gray-600 break-keep">
          {DEEP_LINK_ERROR_MESSAGE}{' '}
          <button
            type="button"
            onClick={() => {
              // 이 버튼은 누르는 순간 "확인 중" 문구로 바뀌어 사라진다. 포커스는 예약 영역으로.
              setDeepLinkStatus('pending');
              refetchReservations();
              setFocusPrimary(true);
            }}
            className={linkButtonClass}>
            다시 시도
          </button>
        </p>
      )}
      {existingLink && (
        <div className="snapshot-booking">
          <p>{linkedLabel ?? '연결된 예약'}</p>
          <p>{LINKED_RESERVATION_HINT}</p>
        </div>
      )}
      {listOpen ? (
        !deepLinkBlocksList && (
          <>
            <ReservationPicker
              onPick={pickReservation}
              selectedId={selectedId}
              category={category}
              reservations={reservations}
              isPending={isReservationsPending}
              isError={isReservationsError}
              isFetching={isReservationsFetching}
              isPaused={isReservationsPaused}
              refetch={refetchReservations}
              focusFirstCard={isChangingReservation}
            />
            {/* 기타 문의만 예약 없이 넘어갈 수 있다. 목록 아래에 두어 먼저 예약을 보게 한다.
                수정 화면의 기존 연결은 서버가 끊지 못하므로 이 버튼을 두지 않는다. 이미
                "관계없음" 인 상태에서 목록을 펼쳤으면 "취소" 가 같은 일을 하므로 두지 않는다. */}
            {isEtc && !existingLink && !noReservation && (
              <button
                type="button"
                onClick={chooseNoReservation}
                className={`${outlineButtonClass} mt-3 w-full`}>
                {NO_RESERVATION_LABEL}
              </button>
            )}
          </>
        )
      ) : (
        <>
          {noReservation && (
            <p className="mb-2 text-sm text-gray-800">{NO_RESERVATION_LABEL}</p>
          )}
          <button
            type="button"
            ref={primaryButtonRef}
            aria-describedby="reservation-requirement"
            onClick={openPicker}
            className={outlineButtonClass}>
            {existingLink ? '다른 예약으로 변경' : '예약 선택'}
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="inquiry-page px-4 sm:px-8 py-8 max-w-2xl mx-auto">
      <div className="inquiry-heading">
        <h1 ref={headingRef} tabIndex={-1}>
          {isEditMode ? '문의 수정' : '문의하기'}
        </h1>
        {category && (
          <label className="category-switch">
            <span className="sr-only">문의 유형</span>
            <select
              ref={categoryRef}
              value={category}
              disabled={locked}
              onChange={e => changeCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map(key => (
                <option key={key} value={key}>
                  {CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </label>
        )}
      </div>
      <div className="space-y-4">
        {!category && (
          <fieldset disabled={locked}>
            <legend className="mb-2 text-sm font-medium text-gray-900">
              문의 유형
            </legend>
            <div className="inquiry-categories">
              {CATEGORY_OPTIONS.map(key => (
                <label key={key}>
                  <input
                    type="radio"
                    name="category"
                    value={key}
                    checked={category === key}
                    onChange={() => {
                      moveToCategory.current = true;
                      changeCategory(key);
                    }}
                    className="h-4 w-4 accent-[#002D56] focus:outline-none"
                  />
                  <span>{CATEGORY_LABELS[key]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {isFacility && (
          <fieldset disabled={locked} className="facility-fields">
            <fieldset
              ref={roomsFieldsetRef}
              tabIndex={-1}
              className="rounded-md focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]">
              <legend className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-900">
                어느 방인가요?
                <span className="text-xs font-normal text-gray-500">필수</span>
              </legend>
              {isRoomsPending && (
                <p className="text-sm text-gray-500">{ROOMS_LOADING_MESSAGE}</p>
              )}
              {roomsUnavailable && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center justify-between gap-3 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700 break-keep">
                  <span>{ROOMS_UNAVAILABLE_MESSAGE}</span>
                  <button
                    type="button"
                    onClick={() => {
                      refetchRooms();
                      roomsFieldsetRef.current?.focus();
                    }}
                    className={linkButtonClass}>
                    다시 시도
                  </button>
                </div>
              )}
              {roomsReady && (
                <div className="flex flex-wrap gap-2">
                  {rooms.map(room => (
                    <label
                      key={room.roomId}
                      className={
                        roomId === room.roomId
                          ? segmentSelectedClass
                          : segmentClass
                      }>
                      <input
                        type="radio"
                        name="room"
                        value={room.roomId}
                        checked={roomId === room.roomId}
                        onChange={() => setRoomId(room.roomId)}
                        className="sr-only"
                      />
                      {roomId === room.roomId && (
                        <Check aria-hidden="true" className="h-4 w-4" />
                      )}
                      {formatInquiryRoom(room.roomName)}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            <div>
              <label
                htmlFor="occurredAt"
                className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-900">
                언제 그랬나요?
                <span className="text-xs font-normal text-gray-500">선택</span>
              </label>
              <input
                id="occurredAt"
                type="datetime-local"
                className={fieldClass}
                value={occurredAt}
                onChange={e => setOccurredAt(e.target.value)}
                aria-describedby={
                  occurredProblem
                    ? 'occurredAt-hint occurredAt-error'
                    : 'occurredAt-hint'
                }
                aria-invalid={Boolean(occurredProblem)}
              />
              <p id="occurredAt-hint" className="mt-1 text-xs text-gray-500">
                {OCCURRED_AT_HINT}
              </p>
              {occurredProblem && (
                <p
                  id="occurredAt-error"
                  role="alert"
                  className="mt-1 text-xs text-red-600">
                  {occurredProblem}
                </p>
              )}
            </div>
          </fieldset>
        )}

        {category &&
          (pickedReservation && !isChangingReservation ? (
            <div className="reservation-sheet">
              <ReservationCallout
                reservation={pickedReservation}
                category="관련 예약"
                action={
                  <>
                    <button
                      type="button"
                      ref={primaryButtonRef}
                      disabled={locked}
                      className="sub-action"
                      onClick={openPicker}>
                      예약 변경
                    </button>
                    {(existingLink || !reservationRequired) && (
                      <button
                        type="button"
                        disabled={locked}
                        className="sub-action"
                        onClick={clearPicked}>
                        {existingLink ? '되돌리기' : '연결 해제'}
                      </button>
                    )}
                  </>
                }
              />
              <AttendanceProcess
                key={category + ':' + pickedReservation.reservationId}
                reservationId={pickedReservation.reservationId}
                optional={!reservationRequired}
              />
            </div>
          ) : (
            <>
              <fieldset className="selection-fields" disabled={locked}>
                {reservationArea}
              </fieldset>
              {existingLink && !isChangingReservation && (
                <AttendanceProcess
                  key={category + ':' + selectedId}
                  reservationId={selectedId}
                  optional={!reservationRequired}
                />
              )}
            </>
          ))}
        {showWriting && (
          <section className="inquiry-writing" aria-labelledby="writing-title">
            <div className="writing-heading">
              <h2 id="writing-title">
                <label htmlFor="content">문의 내용</label>
              </h2>
              {!submitted && <span className="required-mark">필수</span>}
              {!submitted && (
                <span id="content-count" className="editor-count">
                  {remaining.toLocaleString('ko-KR')}자 남음
                </span>
              )}
            </div>
            <div className="inquiry-editor">
              <textarea
                id="content"
                rows={3}
                readOnly={locked}
                placeholder="문의할 내용을 입력해 주세요."
                required
                maxLength={CONTENT_MAX_LENGTH}
                value={content}
                aria-describedby={
                  submitted
                    ? undefined
                    : contentWasBlurred && content.length > 0 && !contentValid
                      ? 'content-count content-warning'
                      : 'content-count'
                }
                onBlur={() => setContentWasBlurred(true)}
                onChange={e => setContent(e.target.value)}
              />
              <div className="editor-actions">
                {contentWasBlurred && content.length > 0 && !contentValid && (
                  <p id="content-warning" role="status">
                    문의 내용을 입력해 주세요.
                  </p>
                )}
                {submitted && (
                  <Link className="new-inquiry" to="/inquiry">
                    문의 내역 보기
                  </Link>
                )}
                {submitted && (
                  <button
                    className="new-inquiry"
                    type="button"
                    onClick={() =>
                      navigate('/inquiry/new', {
                        replace: true,
                        state: { newInquiry: true },
                      })
                    }>
                    새 문의 작성
                  </button>
                )}
                <button
                  type="button"
                  className="inquiry-submit"
                  data-state={
                    submitted ? 'done' : isPending ? 'pending' : 'idle'
                  }
                  disabled={!locked && !canSubmit}
                  aria-disabled={locked || !canSubmit}
                  aria-describedby={
                    !submitted && !canSubmit ? 'content-count' : undefined
                  }
                  onClick={handleSubmit}>
                  {isPending && (
                    <span className="send-spinner" aria-hidden="true" />
                  )}
                  {submitted
                    ? '접수 완료'
                    : isPending
                      ? '보내는 중'
                      : isEditMode
                        ? '수정하기'
                        : '문의 보내기'}
                </button>
                <span role="status" aria-live="polite" className="sr-only">
                  {submitted
                    ? '문의가 접수되었습니다.'
                    : isPending
                      ? '문의를 보내는 중입니다.'
                      : ''}
                </span>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default function InquiryFormPage() {
  const location = useLocation();
  return (
    <InquiryForm key={location.key} focusHeading={location.state?.newInquiry} />
  );
}
