import React, { useEffect, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { ChevronDown } from 'lucide-react';

import '@studyroom/design/tokens.css';
import './inquiry-form.css';

import {
  hasAttachmentSupport,
  useCreateInquiry,
  useMyInquiries,
  useSaveInquiryAttachments,
  useUpdateInquiry,
} from '../../api/inquiry.api';
import { useUserReservation } from '../../api/reservation.api';
import { useInquiryRooms } from '../../api/room.api';
import { useCustomSnackbars } from '../../components/snackbar/SnackBar';
import InfoTip from '../../components/ui/InfoTip';
import { accountKey } from '../../hooks/authSync';
import { queryClient } from '../../queryClient';

import {
  attachmentNotice,
  countAttachmentFailures,
  stoppedBySessionExpiry,
  UPLOAD_FAILED_MESSAGE,
} from './attachmentErrorMessage';
import AttendanceProcess from './AttendanceProcess';
import {
  clearInquiryDraft,
  loadInquiryDraft,
  saveInquiryDraft,
} from './inquiryDraft';
import { inquiryErrorMessage } from './inquiryErrorMessage';
import { CATEGORY_LABELS } from './inquiryLabels';
import { occurredAtProblem, toDateTimeLocal, toInstant } from './occurredAt';
import PhotoPicker from './PhotoPicker';
import ReservationCard from './ReservationCard';
import ReservationPicker from './ReservationPicker';
import {
  formatInquiryRoom,
  formatLocalDateTime,
  formatReservationWhen,
  inquiryBookingParts,
  reservationStateLabel,
} from './reservationView';

const CONTENT_MAX_LENGTH = 1000;
// 초안을 쓰고 읽는 그 순간에 이 탭이 알고 있는 계정. 폼을 연 때의 값을 들고 있지 않는다.
// 폼이 열린 뒤 다른 탭에서 계정이 바뀌면 그 뒤에 쓴 글이 앞 계정의 초안으로 남기 때문이다.
const draftOwner = () => accountKey(queryClient.getQueryData(['me']));
const CATEGORY_OPTIONS = Object.keys(CATEGORY_LABELS);

// 서버에 연결 해제가 없다(수정의 reservationId null = 기존 연결 유지). 그래서 수정 화면은
// "예약과 관계없음" 행을 보이지 않는다. 그 행을 찾는 학생을 위해 카드 제목 옆 InfoTip 에 적는다.
export const LINKED_RESERVATION_HINT =
  '연결한 예약은 다른 예약으로 바꿀 수만 있습니다.';
export const ROOMS_LOADING_MESSAGE = '방 목록을 불러오는 중입니다.';
export const ROOMS_UNAVAILABLE_MESSAGE =
  '방 목록을 불러오지 못했습니다. 내용에 방 번호를 적어 주세요.';
export const DEEP_LINK_PENDING_MESSAGE = '예약을 확인하는 중입니다.';
export const DEEP_LINK_MISSING_MESSAGE =
  '링크로 받은 예약을 찾지 못했습니다. 아래에서 골라 주세요.';
export const DEEP_LINK_ERROR_MESSAGE = '예약을 불러오지 못했습니다.';
export const EDIT_LOADING_MESSAGE = '문의를 불러오는 중입니다.';
export const NO_RESERVATION_LABEL = '예약과 관계없음';
export const UNKNOWN_TIME_LABEL = '시간 모름';
export const OCCURRED_AT_EMPTY_MESSAGE = '시간을 입력해 주세요.';
export const CATEGORY_QUESTION = '무엇을 문의하나요?';
export const ROOM_QUESTION = '어느 방인가요?';
export const TIME_QUESTION = '언제 그랬나요?';
// 출석 이의는 예약이 꼭 있어야 하고, 기타와 시설은 "예약과 관계없음" 도 답이다.
export const RESERVATION_QUESTION = '어느 예약인가요?';
export const RELATED_RESERVATION_QUESTION = '관련 예약이 있나요?';
export const DRAFT_RESTORED_MESSAGE =
  '작성하던 내용을 다시 불러왔습니다. 사진은 다시 골라 주세요.';
export const uploadProgressMessage = ({ current, total }) =>
  `사진 ${current}/${total} 올리는 중`;

// 꺼진 보내기 버튼 옆에 적는 이유. 디자인 규칙이 꺼진 버튼 옆에 이유를 한 줄 적으라고 정한다.
export const SUBMIT_REASONS = {
  reservation: '예약을 고르면 보낼 수 있습니다.',
  room: '방을 고르면 보낼 수 있습니다.',
  time: '시간을 정하면 보낼 수 있습니다.',
  timeProblem: '발생 시각을 고치면 보낼 수 있습니다.',
  related: '관련 예약을 고르면 보낼 수 있습니다.',
  content: '내용을 입력하면 보낼 수 있습니다.',
  photos: '사진을 다 줄이면 보낼 수 있습니다.',
};

const parseCategory = value =>
  CATEGORY_OPTIONS.includes(value) ? value : null;
const parseReservationId = value =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : null;

// CLIENT-001 은 errors[].field 로 어느 입력이 틀렸는지 알려준다.
const hasFieldError = (error, field) => {
  const errors = error?.response?.data?.errors;
  return Array.isArray(errors) && errors.some(item => item?.field === field);
};

// 단계 카드의 머리 줄. 오른쪽 조작(변경, 닫기, 되돌리기)은 짧은 이름의 link 모양 버튼이고,
// aside 는 오른쪽 끝의 보조 글자(남은 글자 수)다.
const PanelHead = ({ id, title, meta, tip, aside, children }) => (
  <div className="panel-head">
    <h2 id={id}>{title}</h2>
    {tip}
    {meta && <span className="panel-meta">{meta}</span>}
    {aside}
    {children && <div className="panel-actions">{children}</div>}
  </div>
);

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
  // 접수 초안(사진을 줄이다 탭이 다시 열린 경우). 딥링크로 온 접수와 수정은 초안을 쓰지 않는다 —
  // 링크가 고른 유형·예약이 먼저다. 첫 렌더에 한 번만 읽어 입력 초기값으로 쓴다.
  const [initialDraft] = useState(() =>
    isEditMode || queryCategory != null || queryReservationId != null
      ? null
      : loadInquiryDraft(draftOwner()),
  );
  const draftCategory = parseCategory(initialDraft?.category);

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
  const { mutateAsync: saveAttachments, isPending: isSavingPhotos } =
    useSaveInquiryAttachments();
  const { openSuccessSnackbar, openErrorSnackbar } = useCustomSnackbars();
  // isPending 은 다음 렌더에서야 true 가 되어 같은 tick 의 두 번째 클릭을 막지 못한다.
  // 실제 차단은 동기 래치가 한다. 사진 업로드가 끝날 때까지 덮는다.
  const submittingRef = useRef(false);
  // 사진을 올리는 동안 학생이 화면을 떠났는지. 떠났으면 이동하지 않고 실패만 스낵바로 알린다.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const inquiry = isEditMode
    ? inquiries?.find(item => String(item.inquiryId) === id)
    : null;
  // 예약이 학생 취소로 지워져 id 가 null 이어도 스냅샷이 남아 있으면 연결로 본다 —
  // 서버(InquiryCommandService.updateMine)는 예약도 스냅샷도 없을 때만 거절한다.
  const existingLink =
    isEditMode &&
    (inquiry?.reservationId != null || inquiry?.reservationSummary != null);

  // 유형은 기본값이 없다 — 시설 고장을 신고하러 온 학생이 "관련 예약 필수" 를 먼저 만나면 안 된다.
  const [category, setCategory] = useState(queryCategory ?? draftCategory);
  const [content, setContent] = useState(
    draftCategory ? initialDraft.content : '',
  );
  // 목록에서 고른 예약 객체. id 만 두면 접힌 줄에 날짜와 호실을 그릴 수 없다.
  const [pickedReservation, setPickedReservation] = useState(null);
  // 기타와 시설에서 학생이 "예약과 관계없음" 을 골랐는지. 예약을 고르면 지운다.
  const [noReservation, setNoReservation] = useState(
    draftCategory != null &&
      draftCategory !== 'ATTENDANCE' &&
      initialDraft.noReservation,
  );
  // 접힌 예약 단계를 '변경' 으로 다시 펼친 상태. '닫기' 나 고르기로 접는다.
  const [isChangingReservation, setIsChangingReservation] = useState(false);
  const categoryRef = useRef(null);
  const moveToCategory = useRef(false);
  useEffect(() => {
    if (moveToCategory.current) {
      categoryRef.current?.focus();
      moveToCategory.current = false;
    }
  }, [category]);
  const [roomId, setRoomId] = useState(
    draftCategory === 'FACILITY' ? initialDraft.roomId : null,
  );
  const [isChangingRoom, setIsChangingRoom] = useState(false);
  // datetime-local 값(로컬 벽시계). 빈 값 = 시간 모름.
  const [occurredAt, setOccurredAt] = useState(
    draftCategory === 'FACILITY' ? initialDraft.occurredAt : '',
  );
  // 시간 단계에 답했는지. '다음' 이나 '시간 모름' 을 누르면 켠다. 답한 뒤 빈 값이면 시간 모름이다.
  const [timeAnswered, setTimeAnswered] = useState(
    draftCategory === 'FACILITY' && initialDraft.timeAnswered,
  );
  const [isChangingTime, setIsChangingTime] = useState(false);
  // 빈 칸으로 '다음' 을 눌렀는지. 입력하면 지운다.
  const [timeEmpty, setTimeEmpty] = useState(false);
  // 새로 고른 사진(브라우저에서 줄인 JPEG)과 '수정하기' 때 지울 기존 사진 id.
  const [photos, setPhotos] = useState([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);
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

  // 단계를 고르거나 접으면 누른 요소가 사라진다. 그 자리에 생긴 요소(대개 '변경')로 포커스를
  // 옮긴다. 그 요소가 없으면(확인 중 문구만 있을 때 등) 단계 카드로 옮긴다.
  const reservationActionRef = useRef(null);
  const reservationAreaRef = useRef(null);
  const roomActionRef = useRef(null);
  const selectedRoomRef = useRef(null);
  const roomAreaRef = useRef(null);
  const timeActionRef = useRef(null);
  const timeInputRef = useRef(null);
  const timeAreaRef = useRef(null);
  const [focusTarget, setFocusTarget] = useState(null);
  useEffect(() => {
    if (!focusTarget) return;
    const targets = {
      reservation: [reservationActionRef, reservationAreaRef],
      room: [roomActionRef, roomAreaRef],
      roomOptions: [selectedRoomRef, roomAreaRef],
      time: [timeActionRef, timeAreaRef],
      timeInput: [timeInputRef, timeAreaRef],
    };
    const [first, fallback] = targets[focusTarget];
    (first.current ?? fallback.current)?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  // 수정 모드 초기값: 캐시에서 찾은 문의로 문의당 한 번만 채운다. 포커스 재조회로 같은 문의의
  // 새 객체가 오면(관리자 답변 등) 참조가 바뀌는데, 그때마다 다시 채우면 고치던 내용이 서버 값으로
  // 되돌아간다. 기존 연결은 읽기 전용 스냅샷으로 따로 보여주므로 고른 예약은 비운다.
  // 수정 화면은 모든 단계에 이미 답한 상태로 연다. 시설 문의의 발생 시각이 비어 있으면 시간 모름이다.
  const initializedInquiryId = useRef(null);
  useEffect(() => {
    if (!inquiry || initializedInquiryId.current === inquiry.inquiryId) return;
    initializedInquiryId.current = inquiry.inquiryId;
    setCategory(inquiry.category);
    setContent(inquiry.content ?? '');
    setPickedReservation(null);
    const linked =
      inquiry.reservationId != null || inquiry.reservationSummary != null;
    setNoReservation(inquiry.category !== 'ATTENDANCE' && !linked);
    setRoomId(inquiry.roomId ?? null);
    setOccurredAt(toDateTimeLocal(inquiry.occurredAt));
    setTimeAnswered(inquiry.category === 'FACILITY');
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
    setIsChangingReservation(false);
    setIsChangingRoom(false);
    setIsChangingTime(false);
    setTimeEmpty(false);
    // "관계없음" 은 기타와 시설에서만 고를 수 있으므로 출석 이의로 바꾸면 지운다.
    if (next === 'ATTENDANCE') setNoReservation(false);
    // 고른 예약은 남긴다. 방과 발생 시각은 시설 밖에서 숨으므로 제출되지 않게 비운다(서버도
    // 정리하지만 이중 방어).
    if (next === 'FACILITY') return;
    setRoomId(null);
    setOccurredAt('');
    setTimeAnswered(false);
  };

  // 기존 사진은 캐시의 문의에서 매번 읽는다. 초기화 effect 에 복사하면 다른 탭에서 지운 사진이 남는다.
  const existingAttachments = Array.isArray(inquiry?.attachments)
    ? inquiry.attachments
    : [];
  const removedIds = removedAttachmentIds.filter(attachmentId =>
    existingAttachments.some(item => item.attachmentId === attachmentId),
  );
  // 사진 API 가 있는 서버인지. 수정은 대상 문의로, 접수는 목록의 첫 문의로 본다. 목록이 비었으면
  // 판단할 수 없으니 그리고, 접수 응답에 필드가 없으면 업로드를 보내지 않는다(handleSubmit).
  const attachmentsSupported = isEditMode
    ? hasAttachmentSupport(inquiry)
    : !Array.isArray(inquiries) ||
      inquiries.length === 0 ||
      hasAttachmentSupport(inquiries[0]);
  // 판정이 거짓으로 바뀌면(목록이 늦게 와 옛 서버로 드러남, 포커스 재조회로 대상 문의의 필드가 빠짐) 사진
  // 줄이 사라진다. 줄이던 사진이 '줄이는 중'으로 남으면 학생이 뺄 수도 없는데 제출이 잠기고, 판정이 다시
  // 참이 되면 끝나지 않는 칸으로 돌아온다. 그래서 담은 사진과 지울 사진을 비운다.
  useEffect(() => {
    if (attachmentsSupported) return;
    setPhotos(prev => (prev.length === 0 ? prev : []));
    setRemovedAttachmentIds(prev => (prev.length === 0 ? prev : []));
  }, [attachmentsSupported]);
  const toggleRemoveAttachment = attachmentId =>
    setRemovedAttachmentIds(prev =>
      prev.includes(attachmentId)
        ? prev.filter(item => item !== attachmentId)
        : [...prev, attachmentId],
    );

  const isFacility = category === 'FACILITY';
  const isEtc = category === 'ETC';
  const reservationRequired = category === 'ATTENDANCE';
  const hasReservation = pickedReservation != null || existingLink;
  const reservationAnswered =
    hasReservation || (!reservationRequired && noReservation);
  const contentValid = content.trim().length > 0;
  const occurredProblem = isFacility ? occurredAtProblem(occurredAt) : null;
  // 분기 순서가 중요하다: 목록이 손에 있으면 재조회가 실패해도 방 버튼을 그린다(예약 목록·문의 내역
  // 목록과 같은 순서). react-query v5 는 재조회 실패 시 data 를 유지한 채 isError 만 켜는데,
  // 그때 안내 상자까지 같이 뜨면 방 버튼이 눈앞에 있는데도 방 없이 제출이 열린다.
  const roomsReady = Array.isArray(rooms) && rooms.length > 0;
  const roomsUnavailable =
    !roomsReady && (isRoomsError || Array.isArray(rooms));
  // 방 목록을 못 받으면 내용에 방 번호를 적으라고 안내하고 다음 단계로 넘어가게 한다.
  const roomDone = !isRoomsPending && (roomId != null || roomsUnavailable);
  // 방 목록에 없으면(수정 화면에서 목록을 아직 못 받았을 때) 문의에 저장된 방 이름을 쓴다.
  const roomName =
    roomId == null
      ? null
      : (Array.isArray(rooms)
          ? rooms.find(room => room.roomId === roomId)?.roomName
          : null) ?? (inquiry?.roomId === roomId ? inquiry.roomName : null);
  const roomCollapsed = roomId != null && roomName != null && !isChangingRoom;
  // 발생 시각이 범위를 벗어나면(오래된 문의를 수정할 때) 접지 않고 입력칸과 이유를 보인다.
  const timeCollapsed = timeAnswered && !isChangingTime && !occurredProblem;
  const timeError = timeEmpty ? OCCURRED_AT_EMPTY_MESSAGE : occurredProblem;

  // 보내기를 막는 첫 단계. 단계는 화면 위에서 아래 순서로 본다.
  let blocked = null;
  if (category === 'ATTENDANCE') {
    if (!hasReservation) blocked = 'reservation';
  } else if (isFacility) {
    if (!roomDone) blocked = 'room';
    else if (!timeAnswered) blocked = 'time';
    else if (occurredProblem) blocked = 'timeProblem';
    else if (!reservationAnswered) blocked = 'related';
  } else if (isEtc && !reservationAnswered) {
    blocked = 'related';
  }
  if (blocked == null && !contentValid) blocked = 'content';
  // 단계 카드를 여닫는 판단(stepsDone)은 사진 판단을 넣기 전의 값으로 한다. 사진을 줄이는 동안 내용
  // 카드가 닫히면 안 된다.
  const stepBlocked = blocked;

  const photosProcessing = photos.some(photo => photo.status === 'processing');
  const photosChanged = photos.length > 0 || removedIds.length > 0;
  // 수정에서 본문이 그대로면 PATCH 를 건너뛰고 사진만 보낸다. 발생 시각 30일 검사가 사흘 뒤 사진만
  // 더하려는 학생을 막지 않게, 그때는 단계 검증을 요구하지 않는다. 서버도 사진 API 에서는 보지 않는다.
  const bodyChanged =
    isEditMode &&
    inquiry != null &&
    (category !== inquiry.category ||
      content.trim() !== (inquiry.content ?? '').trim() ||
      pickedReservation != null ||
      roomId !== (inquiry.roomId ?? null) ||
      occurredAt !== toDateTimeLocal(inquiry.occurredAt));
  const photosOnly = isEditMode && !bodyChanged && photosChanged;
  if (photosOnly) blocked = null;
  if (photosProcessing) blocked = 'photos';
  const canSubmit = Boolean(category) && blocked == null;

  // 문의 내용 카드는 앞 단계를 마친 뒤에 연다. 같이 열어 두면 학생이 예약을 건너뛰고 내용부터
  // 쓴다. 수정 화면과 예약이 담긴 링크로 온 접수는 처음부터 연다. 한 번 내용을 쓰기 시작했으면
  // 유형을 바꾸거나 서버가 고른 예약·방을 거절해 앞 단계가 다시 비어도 닫지 않는다 — 쓰던 글이
  // 눈앞에서 사라지면 안 된다. 그때 제출은 canSubmit 이 막는다.
  // 사진을 담았어도 닫지 않는다. 담은 사진이 눈앞에서 사라지면 안 된다.
  const stepsDone =
    Boolean(category) &&
    (stepBlocked == null ||
      stepBlocked === 'content' ||
      stepBlocked === 'timeProblem');
  const showWriting =
    Boolean(category) &&
    (isEditMode ||
      queryReservationId != null ||
      stepsDone ||
      content.length > 0 ||
      photos.length > 0);
  // 시설은 방, 시간, 관련 예약 순서다. 앞 단계에 답해야 다음 카드가 나온다.
  const showTime = isFacility && (roomDone || timeAnswered);
  const showReservation = Boolean(category) && (!isFacility || timeAnswered);
  // 목록을 펼치는 경우: 학생이 '변경' 으로 다시 펼쳤거나, 아직 아무것도 정하지 않았을 때.
  const listOpen =
    isChangingReservation ||
    (!pickedReservation && !existingLink && !noReservation);
  const selectedId =
    pickedReservation?.reservationId ?? inquiry?.reservationId ?? null;
  const isPending = (isEditMode ? isUpdating : isCreating) || isSavingPhotos;

  const locked = isPending || submitted;
  const remaining = CONTENT_MAX_LENGTH - content.length;
  const showReason = !locked && !canSubmit && Boolean(category);

  const savePhotos = async args => {
    try {
      return await saveAttachments({
        ...args,
        onProgress: progress => {
          if (mountedRef.current) setUploadProgress(progress);
        },
      });
    } finally {
      if (mountedRef.current) setUploadProgress(null);
    }
  };

  // 사진 결과로 다음 화면을 정한다. 모두 성공하면 접수는 이 화면에서 '접수 완료' 로 바꾸고, 수정은
  // 목록으로 간다. 하나라도 실패하면 상세에서 안내한다.
  const finishPhotos = (result, mode, targetId) => {
    // 세션 만료는 SessionExpiryWatcher 가 알리고 로그인 화면으로 보낸다.
    if (stoppedBySessionExpiry(result)) return;
    const failed = countAttachmentFailures(result) > 0;
    if (!mountedRef.current) {
      // 스낵바 제공자는 앱에 하나라 다른 화면에서도 보인다. 상세 안내 대신 한 번 띄운다.
      if (failed) {
        openErrorSnackbar(attachmentNotice({ mode, result }).title, 6000);
      }
      return;
    }
    if (failed) {
      navigate(`/inquiry/${targetId}`, {
        state: { attachmentNotice: attachmentNotice({ mode, result }) },
      });
      return;
    }
    if (mode === 'create') {
      setSubmitted(true);
      return;
    }
    openSuccessSnackbar(
      mode === 'photos' ? '사진을 저장했습니다.' : '문의를 수정했습니다.',
      3000,
    );
    navigate('/inquiry');
  };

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
      // 고른 순서대로 한 장씩 올린다. 원래 파일명은 보내지 않는다(개인정보가 섞일 수 있다).
      const uploads = photos
        .filter(photo => photo.status === 'ready')
        .map((photo, index) => ({
          blob: photo.blob,
          fileName: `photo-${index + 1}.jpg`,
        }));

      if (isEditMode) {
        // 본문 PATCH 가 INQUIRY-003 으로 실패하면 아래 catch 가 처리하고 사진 요청은 나가지 않는다.
        if (!photosOnly) {
          await updateInquiry({ inquiryId: inquiry.inquiryId, ...payload });
        }
        if (!photosChanged) {
          openSuccessSnackbar('문의를 수정했습니다.', 3000);
          navigate('/inquiry');
          return;
        }
        const result = await savePhotos({
          inquiryId: inquiry.inquiryId,
          existingCount: existingAttachments.length,
          deletes: removedIds,
          uploads,
        });
        finishPhotos(
          result,
          photosOnly ? 'photos' : 'update',
          inquiry.inquiryId,
        );
        return;
      }

      const created = await createInquiry(payload);
      // 문의는 이미 생겼다. 업로드 중에 탭이 죽어 초안이 되살아나면 같은 문의를 다시 접수하게 된다.
      clearInquiryDraft();
      if (uploads.length === 0) {
        setSubmitted(true);
        return;
      }
      const createdId = created?.data?.inquiryId;
      if (createdId == null) {
        openErrorSnackbar(UPLOAD_FAILED_MESSAGE, 3000);
        setSubmitted(true);
        return;
      }
      if (!hasAttachmentSupport(created?.data)) {
        navigate(`/inquiry/${createdId}`, {
          state: {
            attachmentNotice: attachmentNotice({ mode: 'unavailable' }),
          },
        });
        return;
      }
      const result = await savePhotos({
        inquiryId: createdId,
        existingCount: 0,
        uploads,
      });
      finishPhotos(result, 'create', createdId);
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

  const openReservationList = () => setIsChangingReservation(true);
  const closeReservationList = () => {
    setIsChangingReservation(false);
    setFocusTarget('reservation');
  };
  const pickReservation = reservation => {
    setPickedReservation(reservation);
    setNoReservation(false);
    setIsChangingReservation(false);
    // 한 번 고르면 딥링크 안내는 역할을 다했다. 남겨 두면 나중에 목록을 다시 펼쳤을 때
    // "아래에서 골라 주세요" 가 되살아난다.
    setDeepLinkStatus(null);
    setFocusTarget('reservation');
  };
  // 기타와 시설에서 예약 없이 넘어간다. 고른 예약을 끊을 때도 '변경' 에서 이 행을 고른다.
  const chooseNoReservation = () => {
    setPickedReservation(null);
    setNoReservation(true);
    setIsChangingReservation(false);
    setDeepLinkStatus(null);
    setFocusTarget('reservation');
  };
  // 수정 화면에서 다른 예약을 골랐다가 원래 연결로 돌아간다.
  const revertToLinked = () => {
    setPickedReservation(null);
    setFocusTarget('reservation');
  };
  const pickRoom = nextRoomId => {
    setRoomId(nextRoomId);
    setIsChangingRoom(false);
    setFocusTarget('room');
  };
  const openRooms = () => {
    setIsChangingRoom(true);
    setFocusTarget('roomOptions');
  };
  const closeRooms = () => {
    setIsChangingRoom(false);
    setFocusTarget('room');
  };
  const confirmTime = () => {
    if (!occurredAt) {
      setTimeEmpty(true);
      return;
    }
    if (occurredProblem) return;
    setTimeAnswered(true);
    setIsChangingTime(false);
    setFocusTarget('time');
  };
  const skipTime = () => {
    setOccurredAt('');
    setTimeEmpty(false);
    setTimeAnswered(true);
    setIsChangingTime(false);
    setFocusTarget('time');
  };
  const openTime = () => {
    setIsChangingTime(true);
    setFocusTarget('timeInput');
  };

  if (isEditMode && isListPending) {
    return (
      <div className="inquiry-page px-4 sm:px-8 py-8 max-w-2xl mx-auto">
        <div className="inquiry-heading">
          <h1 ref={headingRef} tabIndex={-1}>
            문의 수정
          </h1>
        </div>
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
  const linkedParts = existingLink ? inquiryBookingParts(inquiry) : null;

  const categoryPanel = (
    <fieldset
      className="inquiry-panel"
      disabled={locked}
      aria-labelledby="category-title">
      <PanelHead id="category-title" title={CATEGORY_QUESTION} />
      <ul className="choice-list flush-top">
        {CATEGORY_OPTIONS.map(key => (
          <li key={key}>
            <label className="choice-row">
              <input
                type="radio"
                name="category"
                value={key}
                checked={category === key}
                onChange={() => {
                  moveToCategory.current = true;
                  changeCategory(key);
                }}
                className="sr-only"
              />
              <span className="choice-mark" aria-hidden="true" />
              <span className="choice-text">{CATEGORY_LABELS[key]}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );

  const roomPanel = (
    <fieldset
      ref={roomAreaRef}
      tabIndex={-1}
      disabled={locked}
      className="inquiry-panel"
      aria-labelledby="room-title">
      <PanelHead
        id="room-title"
        title={ROOM_QUESTION}
        meta={roomCollapsed ? null : '필수'}>
        {roomCollapsed && (
          <button
            type="button"
            ref={roomActionRef}
            aria-label="방 변경"
            className="panel-action"
            onClick={openRooms}>
            변경
          </button>
        )}
        {isChangingRoom && roomName != null && (
          <button type="button" className="panel-action" onClick={closeRooms}>
            닫기
          </button>
        )}
      </PanelHead>
      {roomCollapsed ? (
        <div className="picked">
          <span className="choice-text">{formatInquiryRoom(roomName)}</span>
        </div>
      ) : (
        <div>
          {isRoomsPending && (
            <p className="panel-status">{ROOMS_LOADING_MESSAGE}</p>
          )}
          {roomsUnavailable && (
            <div role="status" aria-live="polite" className="panel-notice">
              <span>{ROOMS_UNAVAILABLE_MESSAGE}</span>
              <button
                type="button"
                className="choice-link"
                onClick={() => {
                  // 이 버튼은 누르는 순간 로딩 문구로 바뀌어 사라진다. 포커스는 방 카드로.
                  refetchRooms();
                  roomAreaRef.current?.focus();
                }}>
                다시 시도
              </button>
            </div>
          )}
          {roomsReady && (
            <div className="room-options">
              {rooms.map(room => (
                <button
                  key={room.roomId}
                  type="button"
                  ref={roomId === room.roomId ? selectedRoomRef : undefined}
                  aria-pressed={roomId === room.roomId}
                  className="room-option"
                  onClick={() => pickRoom(room.roomId)}>
                  {formatInquiryRoom(room.roomName)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </fieldset>
  );

  const timePanel = (
    <fieldset
      ref={timeAreaRef}
      tabIndex={-1}
      disabled={locked}
      className="inquiry-panel"
      aria-labelledby="time-title">
      <PanelHead
        id="time-title"
        title={
          timeCollapsed ? (
            TIME_QUESTION
          ) : (
            <label htmlFor="occurredAt">{TIME_QUESTION}</label>
          )
        }>
        {timeCollapsed && (
          <button
            type="button"
            ref={timeActionRef}
            aria-label="시간 변경"
            className="panel-action"
            onClick={openTime}>
            변경
          </button>
        )}
      </PanelHead>
      {timeCollapsed ? (
        <div className="picked">
          <span className="choice-text">
            {occurredAt ? formatLocalDateTime(occurredAt) : UNKNOWN_TIME_LABEL}
          </span>
        </div>
      ) : (
        <div>
          <input
            id="occurredAt"
            ref={timeInputRef}
            type="datetime-local"
            className="time-input"
            value={occurredAt}
            onChange={e => {
              setOccurredAt(e.target.value);
              setTimeEmpty(false);
            }}
            aria-describedby={timeError ? 'occurredAt-error' : undefined}
            aria-invalid={Boolean(timeError)}
          />
          {timeError && (
            <p id="occurredAt-error" role="alert" className="field-error">
              {timeError}
            </p>
          )}
          <div className="panel-buttons">
            <button
              type="button"
              className="form-button is-secondary"
              onClick={skipTime}>
              {UNKNOWN_TIME_LABEL}
            </button>
            <button
              type="button"
              className="form-button is-primary"
              onClick={confirmTime}>
              다음
            </button>
          </div>
        </div>
      )}
    </fieldset>
  );

  let reservationBody;
  if (listOpen) {
    reservationBody = !deepLinkBlocksList && (
      <div>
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
        {/* 기타와 시설은 예약 없이 넘어갈 수 있다. 목록 아래에 두어 먼저 예약을 보게 한다.
            수정 화면의 기존 연결은 서버가 끊지 못하므로 이 행을 두지 않는다. */}
        {!reservationRequired && !existingLink && (
          <ul className="choice-list is-separate">
            <li>
              <button
                type="button"
                aria-pressed={noReservation}
                className="choice-row"
                onClick={chooseNoReservation}>
                <span className="choice-mark" aria-hidden="true" />
                <span className="choice-text">{NO_RESERVATION_LABEL}</span>
              </button>
            </li>
          </ul>
        )}
      </div>
    );
  } else if (pickedReservation) {
    reservationBody = (
      <div>
        <div className="picked">
          <ReservationCard
            showMark={false}
            when={formatReservationWhen(pickedReservation)}
            room={formatInquiryRoom(pickedReservation.roomName)}
            state={reservationStateLabel(pickedReservation)}
          />
        </div>
        <div className="inquiry-inset">
          <AttendanceProcess
            key={category + ':' + pickedReservation.reservationId}
            reservationId={pickedReservation.reservationId}
            optional={!reservationRequired}
          />
        </div>
      </div>
    );
  } else if (existingLink) {
    reservationBody = (
      <div>
        <div className="picked">
          <ReservationCard
            showMark={false}
            when={linkedParts?.when ?? '연결된 예약'}
            room={linkedParts?.room}
          />
        </div>
        <div className="inquiry-inset">
          <AttendanceProcess
            key={category + ':' + selectedId}
            reservationId={selectedId}
            optional={!reservationRequired}
          />
        </div>
      </div>
    );
  } else {
    reservationBody = (
      <div className="picked">
        <span className="choice-text">{NO_RESERVATION_LABEL}</span>
      </div>
    );
  }

  const reservationPanel = (
    <fieldset
      ref={reservationAreaRef}
      tabIndex={-1}
      disabled={locked}
      className="inquiry-panel"
      aria-labelledby="reservation-title">
      <PanelHead
        id="reservation-title"
        title={
          reservationRequired
            ? RESERVATION_QUESTION
            : RELATED_RESERVATION_QUESTION
        }
        tip={existingLink && <InfoTip>{LINKED_RESERVATION_HINT}</InfoTip>}
        meta={listOpen && reservationRequired ? '필수' : null}>
        {isChangingReservation && (
          <button
            type="button"
            className="panel-action"
            onClick={closeReservationList}>
            닫기
          </button>
        )}
        {!listOpen && existingLink && pickedReservation && (
          <button
            type="button"
            className="panel-action"
            onClick={revertToLinked}>
            되돌리기
          </button>
        )}
        {!listOpen && (
          <button
            type="button"
            ref={reservationActionRef}
            aria-label="예약 변경"
            className="panel-action"
            onClick={openReservationList}>
            변경
          </button>
        )}
      </PanelHead>
      {deepLinkStatus === 'pending' && (
        <p className="panel-status">{DEEP_LINK_PENDING_MESSAGE}</p>
      )}
      {deepLinkStatus === 'missing' && (
        <p role="status" aria-live="polite" className="panel-status">
          {DEEP_LINK_MISSING_MESSAGE}
        </p>
      )}
      {deepLinkStatus === 'error' && (
        <div role="status" aria-live="polite" className="panel-notice">
          <span>{DEEP_LINK_ERROR_MESSAGE}</span>
          <button
            type="button"
            onClick={() => {
              // 이 버튼은 누르는 순간 "확인 중" 문구로 바뀌어 사라진다. 포커스는 예약 카드로.
              setDeepLinkStatus('pending');
              refetchReservations();
              setFocusTarget('reservation');
            }}
            className="choice-link">
            다시 시도
          </button>
        </div>
      )}
      {reservationBody}
    </fieldset>
  );

  const writingPanel = (
    <section
      className="inquiry-panel inquiry-writing"
      aria-labelledby="writing-title">
      <PanelHead
        id="writing-title"
        title={<label htmlFor="content">문의 내용</label>}
        meta={submitted ? null : '필수'}
        aside={
          !submitted && (
            <span id="content-count" className="panel-count">
              {remaining.toLocaleString('ko-KR')}자 남음
            </span>
          )
        }
      />
      <textarea
        id="content"
        rows={3}
        readOnly={locked}
        placeholder="문의할 내용을 입력해 주세요."
        required
        maxLength={CONTENT_MAX_LENGTH}
        value={content}
        aria-describedby={submitted ? undefined : 'content-count'}
        onChange={e => setContent(e.target.value)}
      />
      {attachmentsSupported && (
        <PhotoPicker
          photos={photos}
          onPhotosChange={setPhotos}
          existingAttachments={existingAttachments}
          removedIds={removedIds}
          onToggleRemove={toggleRemoveAttachment}
          inquiryId={inquiry?.inquiryId ?? null}
          disabled={locked}
          readOnly={submitted}
          onBeforeProcess={
            isEditMode
              ? undefined
              : () =>
                  saveInquiryDraft({
                    owner: draftOwner(),
                    category,
                    content,
                    roomId,
                    occurredAt,
                    timeAnswered,
                    noReservation,
                  })
          }
        />
      )}
      <div className="editor-actions">
        {uploadProgress && (
          <p role="status" aria-live="polite" className="submit-reason">
            {uploadProgressMessage(uploadProgress)}
          </p>
        )}
        {showReason && (
          <p id="submit-reason" className="submit-reason">
            {SUBMIT_REASONS[blocked]}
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
          className="form-button is-primary inquiry-submit"
          data-state={submitted ? 'done' : isPending ? 'pending' : 'idle'}
          disabled={!locked && !canSubmit}
          aria-disabled={locked || !canSubmit}
          aria-describedby={showReason ? 'submit-reason' : undefined}
          onClick={handleSubmit}>
          {isPending && <span className="send-spinner" aria-hidden="true" />}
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
    </section>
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
      {initialDraft && draftCategory && (
        <p role="status" aria-live="polite" className="draft-notice">
          {DRAFT_RESTORED_MESSAGE}
        </p>
      )}
      <div className="inquiry-steps">
        {!category && categoryPanel}
        {isFacility && roomPanel}
        {showTime && timePanel}
        {showReservation && reservationPanel}
        {showWriting && writingPanel}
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
