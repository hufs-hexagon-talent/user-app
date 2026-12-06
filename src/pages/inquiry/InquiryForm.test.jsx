import { vi } from 'vitest';
const {
  mockOpenSuccessSnackbar,
  mockOpenErrorSnackbar,
  mockNavigate,
  mockReservations,
  mockRooms,
  mockEdit,
} = vi.hoisted(() => {
  const mockOpenSuccessSnackbar = vi.fn();
  const mockOpenErrorSnackbar = vi.fn();
  const mockNavigate = vi.fn();
  const mockReservations = (over = {}) =>
    useUserReservation.mockReturnValue({
      data: [RESERVATION_A, RESERVATION_B],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      ...over,
    });
  const mockRooms = (over = {}) =>
    useInquiryRooms.mockReturnValue({
      data: ROOMS,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      ...over,
    });
  const mockEdit = inquiry => {
    mockParamsValue = {
      id: String(inquiry.inquiryId),
    };
    useMyInquiries.mockReturnValue({
      data: [inquiry],
      isPending: false,
    });
  };
  return {
    mockOpenSuccessSnackbar,
    mockOpenErrorSnackbar,
    mockNavigate,
    mockReservations,
    mockRooms,
    mockEdit,
  };
});
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  useCreateInquiry,
  useMyInquiries,
  useUpdateInquiry,
} from '../../api/inquiry.api';
import { useUserReservation } from '../../api/reservation.api';
import { useInquiryRooms } from '../../api/room.api';
import InquiryForm, {
  DEEP_LINK_ERROR_MESSAGE,
  DEEP_LINK_MISSING_MESSAGE,
  DEEP_LINK_PENDING_MESSAGE,
  EDIT_LOADING_MESSAGE,
  LINKED_RESERVATION_HINT,
  NO_RESERVATION_LABEL,
  OCCURRED_AT_EMPTY_MESSAGE,
  ROOMS_LOADING_MESSAGE,
  ROOMS_UNAVAILABLE_MESSAGE,
  SUBMIT_REASONS,
  UNKNOWN_TIME_LABEL,
} from './InquiryForm';
import { FUTURE_MESSAGE, TOO_OLD_MESSAGE } from './occurredAt';
import { formatLocalDateTime } from './reservationView';
import { PICKER_LOADING_MESSAGE } from './ReservationPicker';
vi.mock('../../api/inquiry.api', () => ({
  useAttendanceProcess: () => ({ isPending: true }),
  useMyInquiries: vi.fn(),
  useCreateInquiry: vi.fn(),
  useUpdateInquiry: vi.fn(),
}));
vi.mock('../../api/reservation.api', () => ({
  useUserReservation: vi.fn(),
}));
vi.mock('../../api/room.api', () => ({
  useInquiryRooms: vi.fn(),
}));
vi.mock('../../components/snackbar/SnackBar', () => ({
  useCustomSnackbars: () => ({
    openSuccessSnackbar: mockOpenSuccessSnackbar,
    openErrorSnackbar: mockOpenErrorSnackbar,
  }),
}));
let mockParamsValue = {};
let mockSearchParamsValue = new URLSearchParams();
vi.mock('react-router-dom', () => ({
  useLocation: () => ({ key: 'form' }),
  Link: ({ to, children, ...props }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => mockNavigate,
  useParams: () => mockParamsValue,
  useSearchParams: () => [mockSearchParamsValue, vi.fn()],
}));
const doCreate = vi.fn();
const doUpdate = vi.fn();

// 종료 시각이 과거여야 NOT_VISITED 가 "미출석" 으로 고정된다(미래면 "예약").
const RESERVATION_A = {
  reservationId: 10,
  roomName: '201',
  partitionNumber: 'A',
  reservationStartTime: '2026-08-05T10:00:00',
  reservationEndTime: '2026-08-05T11:00:00',
  reservationState: 'NOT_VISITED',
};
const RESERVATION_B = {
  reservationId: 20,
  roomName: '302',
  partitionNumber: 'B',
  reservationStartTime: '2026-08-06T14:00:00',
  reservationEndTime: '2026-08-06T15:00:00',
  reservationState: 'VISITED',
};
const CARD_A = '2026-08-05 10:00~11:00 201호 미출석';
const CARD_B = '2026-08-06 14:00~15:00 302호 출석';
const ROOMS = [
  {
    roomId: 1,
    roomName: '306',
    departmentId: 1,
  },
  {
    roomId: 2,
    roomName: '428',
    departmentId: 1,
  },
];
const chooseCategory = label => {
  const types = screen.queryByRole('combobox', { name: '문의 유형' });
  if (types) {
    fireEvent.change(types, {
      target: {
        value: within(types).getByRole('option', { name: label }).value,
      },
    });
  } else {
    fireEvent.click(screen.getByRole('radio', { name: label }));
  }
};
const typeContent = text =>
  fireEvent.change(screen.getByRole('textbox', { name: '문의 내용' }), {
    target: {
      value: text,
    },
  });
// 비활성 버튼 클릭은 조용히 삼켜져 뒤의 waitFor 타임아웃으로만 보인다. 여기서 먼저 잡는다.
const submit = () => {
  const button = screen.getByRole('button', {
    name: /문의 보내기|수정하기/,
  });
  expect(button).toBeEnabled();
  fireEvent.click(button);
};
// 예약 단계에 아직 답하지 않았으면 목록이 바로 펼쳐져 있다. 고른 뒤나 "관계없음" 뒤에는
// 카드 머리의 '변경'(접근 이름 '예약 변경')을 눌러야 펼쳐진다.
const openPicker = () => {
  const toggle = screen.queryByRole('button', { name: '예약 변경' });
  if (toggle) fireEvent.click(toggle);
};
const pickCard = name =>
  fireEvent.click(
    within(reservationArea()).getByRole('button', {
      name,
    }),
  );
const closePicker = () =>
  fireEvent.click(screen.getByRole('button', { name: '닫기' }));
// 카드(접근 이름이 있는 버튼)만 고른다.
const pickedCardInList = () =>
  within(reservationArea())
    .getAllByRole('button', {
      pressed: true,
    })
    .filter(button => button.hasAttribute('aria-label'));
// 예약 단계 카드. 출석 이의는 '어느 예약인가요?', 기타와 시설은 '관련 예약이 있나요?' 다.
const reservationArea = () =>
  screen.getByRole('group', {
    name: /^(어느 예약인가요|관련 예약이 있나요)\?$/,
  });
const cardsInList = () =>
  within(reservationArea())
    .getAllByRole('button')
    .filter(
      button =>
        button.hasAttribute('aria-pressed') &&
        button.hasAttribute('aria-label'),
    );
const skipReservation = () =>
  fireEvent.click(screen.getByRole('button', { name: NO_RESERVATION_LABEL }));
const writingBox = () => screen.queryByRole('textbox', { name: '문의 내용' });
const pickRoom = name =>
  fireEvent.click(
    screen.getByRole('button', {
      name,
    }),
  );
const setOccurredAt = value =>
  fireEvent.change(
    screen.getByLabelText(/언제 그랬나요/, { selector: 'input' }),
    {
      target: {
        value,
      },
    },
  );
// 시설의 시간 단계. '다음' 은 입력한 시각으로, '시간 모름' 은 빈 값으로 답한다.
const confirmTime = () =>
  fireEvent.click(screen.getByRole('button', { name: '다음' }));
const skipTime = () =>
  fireEvent.click(screen.getByRole('button', { name: '시간 모름' }));
const localValue = date => {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
// 발생 시각 픽스처는 상대 시각으로 — 고정 날짜는 30일이 지나면 "범위 밖" 상태로 시작한다.
// datetime-local 은 분 단위라 초를 0 으로 맞춰야 왕복이 맞는다.
const hoursAgo = hours => {
  const date = new Date(Date.now() - hours * 60 * 60 * 1000);
  date.setSeconds(0, 0);
  return date;
};
const editInquiry = (over = {}) => ({
  inquiryId: 9,
  category: 'ATTENDANCE',
  content: '출석이 안 잡혔어요',
  status: 'OPEN',
  adminMemo: null,
  reservationId: 10,
  reservationSummary: '2026-08-05 10:00~11:00 201-A',
  roomId: null,
  roomName: null,
  occurredAt: null,
  ...over,
});
const doubleTap = async button => {
  await act(async () => {
    button.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
      }),
    );
    button.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
      }),
    );
  });
};
beforeEach(() => {
  vi.clearAllMocks();
  mockParamsValue = {};
  mockSearchParamsValue = new URLSearchParams();
  doCreate.mockResolvedValue({});
  doUpdate.mockResolvedValue({});
  useCreateInquiry.mockReturnValue({
    mutateAsync: doCreate,
    isPending: false,
  });
  useUpdateInquiry.mockReturnValue({
    mutateAsync: doUpdate,
    isPending: false,
  });
  useMyInquiries.mockReturnValue({
    data: [],
    isPending: false,
  });
  mockReservations();
  mockRooms();
});
describe('InquiryForm 유형 선택', () => {
  // 기본값이 ATTENDANCE 라 고장 신고자가 "관련 예약 필수" 를 먼저 만났다. 유형을 고르기 전엔 아무것도 묻지 않는다.
  it('유형을 고르기 전에는 라디오 카드 셋만 있고 필드·제출이 없다', () => {
    render(<InquiryForm />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(
      screen.queryByRole('radio', {
        checked: true,
      }),
    ).toBeNull();
    expect(
      screen.queryByText('출석했는데 미출석으로 표시돼요'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '문의 내용' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: '문의 보내기' }),
    ).not.toBeInTheDocument();
  });
  it('쿼리의 category 로 카드를 미리 고르고, 잘못된 값은 무시한다', () => {
    mockSearchParamsValue = new URLSearchParams('category=FACILITY');
    const { unmount } = render(<InquiryForm />);
    expect(screen.getByRole('combobox', { name: '문의 유형' })).toHaveValue(
      'FACILITY',
    );
    expect(
      screen.getByRole('group', {
        name: /어느 방인가요/,
      }),
    ).toBeInTheDocument();
    unmount();
    mockSearchParamsValue = new URLSearchParams('category=BOGUS');
    render(<InquiryForm />);
    expect(
      screen.queryByRole('radio', {
        checked: true,
      }),
    ).toBeNull();
  });
  it('쿼리의 reservationId 가 양의 정수가 아니면 무시한다', () => {
    ['abc', '1.5', '-1'].forEach(value => {
      mockSearchParamsValue = new URLSearchParams(
        `category=ATTENDANCE&reservationId=${value}`,
      );
      const { unmount } = render(<InquiryForm />);
      expect(screen.queryByText(DEEP_LINK_PENDING_MESSAGE)).toBeNull();
      expect(screen.queryByText(DEEP_LINK_MISSING_MESSAGE)).toBeNull();
      expect(
        within(reservationArea()).getByRole('button', { name: CARD_A }),
      ).toBeInTheDocument();
      expect(writingBox()).toBeNull();
      unmount();
    });
  });

  // 폼이 isFetching 을 내리지 않으면 목록의 다시 시도가 진행 중을 표시하지 못한다.
  it('재조회 중이면 예약 목록의 다시 시도는 잠겨 있다', () => {
    mockSearchParamsValue = new URLSearchParams('category=ATTENDANCE');
    mockReservations({
      isError: true,
      isFetching: true,
    });
    render(<InquiryForm />);
    expect(
      within(reservationArea()).getByRole('button', {
        name: '다시 불러오는 중',
      }),
    ).toBeDisabled();
  });
  it('유형을 바꿔도 같은 작성란과 초안을 유지한다', () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    expect(screen.getByRole('textbox', { name: '문의 내용' })).toHaveAttribute(
      'placeholder',
      '문의할 내용을 입력해 주세요.',
    );
    typeContent('초안');
    chooseCategory('출석·예약 이의');
    expect(screen.getByRole('textbox', { name: '문의 내용' })).toHaveValue(
      '초안',
    );
    expect(screen.getByRole('textbox', { name: '문의 내용' })).toHaveAttribute(
      'placeholder',
      '문의할 내용을 입력해 주세요.',
    );
  });
  it('문의 내용은 1000자 제한과 함께 글자 수를 보여준다', () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    const textarea = screen.getByRole('textbox', { name: '문의 내용' });
    expect(textarea.maxLength).toBe(1000);
    expect(screen.getByText('1,000자 남음')).toBeInTheDocument();
    fireEvent.change(textarea, {
      target: {
        value: '안녕하세요',
      },
    });
    expect(screen.getByText('995자 남음')).toBeInTheDocument();
  });
});
describe('InquiryForm 출석·예약 이의', () => {
  it('예약을 고르기 전에는 내용 입력칸이 없고, 고르면 나타나며 reservationId 만 보낸다', async () => {
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    expect(writingBox()).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: '문의 보내기',
      }),
    ).toBeNull();
    expect(within(reservationArea()).getByText('필수')).toBeInTheDocument();
    expect(
      screen.queryByText('예약을 특정할 수 없는 출석 문제는 기타로'),
    ).not.toBeInTheDocument();
    pickCard(CARD_A);
    expect(screen.getByText('201호')).toBeInTheDocument();
    // 내용이 비어 있으면 보내기 버튼은 꺼져 있고, 버튼 옆 한 줄이 이유를 말한다.
    const send = screen.getByRole('button', { name: '문의 보내기' });
    expect(send).toBeDisabled();
    expect(send).toHaveAccessibleDescription(SUBMIT_REASONS.content);
    typeContent('출석이 안 잡혀요');
    expect(send).not.toHaveAccessibleDescription();
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith({
        category: 'ATTENDANCE',
        content: '출석이 안 잡혀요',
        reservationId: 10,
        roomId: null,
        occurredAt: null,
      }),
    );
    expect(
      await screen.findByRole('button', { name: '접수 완료' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('link', { name: '문의 내역 보기' }),
    ).toHaveAttribute('href', '/inquiry');
  });
  it('유형을 고르면 예약 목록이 바로 펼쳐져 카드에 시각·호실·상태가 보이고, 예약이 없으면 빈 상태 안내가 보인다', () => {
    const { unmount } = render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    const area = reservationArea();
    expect(
      within(area).getByRole('button', {
        name: CARD_B,
      }),
    ).toBeInTheDocument();
    expect(
      within(area).getByRole('button', {
        name: CARD_A,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    mockReservations({
      data: [],
    });
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    expect(
      within(reservationArea()).getByText(/예약 내역이 없습니다\./),
    ).toBeInTheDocument();
  });
  it('고른 예약을 변경 버튼으로 바꿀 수 있고, 출석 유형에는 선택 해제가 없다', () => {
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    openPicker();
    pickCard(CARD_A);
    expect(
      screen.queryByRole('button', {
        name: '연결 해제',
      }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('button', {
        name: '예약 변경',
      }),
    );
    expect(pickedCardInList()[0]).toHaveAccessibleName(CARD_A);
    pickCard(CARD_B);
    expect(screen.getByText('302호')).toBeInTheDocument();
    expect(screen.queryByText('201호')).toBeNull();
  });
  it('예약을 고르면 포커스가 변경 버튼으로 간다', async () => {
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    openPicker();
    pickCard(CARD_A);
    const changeButton = screen.getByRole('button', {
      name: '예약 변경',
    });
    await waitFor(() => expect(changeButton).toHaveFocus());
  });

  // "예약 변경" 은 누르면 사라진다. 포커스가 body 로 떨어지지 않게 첫 카드로 옮긴다.
  it('예약 변경을 누르면 목록이 다시 펼쳐지고 첫 카드로 포커스가 간다', async () => {
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    pickCard(CARD_A);
    fireEvent.click(screen.getByRole('button', { name: '예약 변경' }));
    await waitFor(() => expect(cardsInList()[0]).toHaveFocus());
  });

  // /check 표의 "문의" 링크는 예약이 확정된 채로 폼을 연다 — 주 흐름에서 피커를 열지 않는다.
  it('딥링크 reservationId 가 목록에 있으면 확정 카드로 그리고 피커 없이 제출한다', async () => {
    mockSearchParamsValue = new URLSearchParams(
      'category=ATTENDANCE&reservationId=10',
    );
    render(<InquiryForm />);
    expect(screen.getByRole('combobox', { name: '문의 유형' })).toHaveValue(
      'ATTENDANCE',
    );
    expect(screen.getByText('201호')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByRole('button', {
        name: '예약 변경',
      }),
    ).toBeInTheDocument();
    typeContent('QR 을 찍었는데 미출석');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: 10,
        }),
      ),
    );
  });
  it('딥링크는 목록이 로드되는 동안 확인 중 문구와 내용 입력칸을 보이고, 못 찾으면 안내 아래 목록을 펼치며, 고르면 안내가 사라진다', () => {
    mockSearchParamsValue = new URLSearchParams(
      'category=ATTENDANCE&reservationId=999',
    );
    mockReservations({
      data: undefined,
      isPending: true,
    });
    const { rerender } = render(<InquiryForm />);
    expect(screen.getByText(DEEP_LINK_PENDING_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText(DEEP_LINK_MISSING_MESSAGE)).toBeNull();
    // 확인 중 문구와 목록 로딩 문구를 겹쳐 보이지 않는다.
    expect(screen.queryByText(PICKER_LOADING_MESSAGE)).toBeNull();
    expect(writingBox()).toBeInTheDocument();
    mockReservations();
    rerender(<InquiryForm />);
    expect(screen.getByText(DEEP_LINK_MISSING_MESSAGE)).toBeInTheDocument();
    expect(
      within(reservationArea()).getByRole('button', { name: CARD_A }),
    ).toBeInTheDocument();
    pickCard(CARD_A);
    expect(screen.queryByText(DEEP_LINK_MISSING_MESSAGE)).toBeNull();
    expect(screen.getByText('201호')).toBeInTheDocument();

    // 기타로 바꿔 선택을 해제해도 "아래에서 골라 주세요" 가 되살아나면 안 된다.
    chooseCategory('기타');
    openPicker();
    skipReservation();
    expect(screen.queryByText(DEEP_LINK_MISSING_MESSAGE)).toBeNull();
  });

  // "다시 시도" 는 누르는 순간 "확인 중" 문구로 바뀌어 사라진다. 포커스가 body 로 떨어지면 안 된다.
  it('딥링크 중 예약 조회가 실패하면 실패 문구와 다시 시도를 보여주고, 다시 시도 뒤 포커스는 관련 예약 영역으로 간다', async () => {
    mockSearchParamsValue = new URLSearchParams(
      'category=ATTENDANCE&reservationId=10',
    );
    const refetch = vi.fn();
    mockReservations({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    render(<InquiryForm />);
    expect(
      screen.getByText(new RegExp(DEEP_LINK_ERROR_MESSAGE)),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(reservationArea()).toHaveFocus());
  });
  it('선택한 예약을 서버가 거절하면(INQUIRY-002) 선택을 비우고 목록을 다시 읽는다', async () => {
    const refetch = vi.fn();
    mockReservations({
      refetch,
    });
    doCreate.mockRejectedValue({
      response: {
        status: 400,
        data: {
          code: 'INQUIRY-002',
          message: '서버 원문',
        },
      },
    });
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    pickCard(CARD_A);
    typeContent('출석이 안 잡혀요');
    refetch.mockClear();
    submit();
    await waitFor(() =>
      expect(mockOpenErrorSnackbar).toHaveBeenCalledWith(
        '선택한 예약을 찾을 수 없습니다. 본인 예약만 선택할 수 있습니다.',
        3000,
      ),
    );
    expect(
      within(reservationArea()).getByRole('button', { name: CARD_A }),
    ).toHaveAttribute('aria-pressed', 'false');
    // 앞 단계가 다시 비어도 쓰던 내용은 닫지 않는다. 제출만 잠긴다.
    expect(writingBox()).toHaveValue('출석이 안 잡혀요');
    expect(screen.getByRole('button', { name: '문의 보내기' })).toBeDisabled();
    expect(refetch).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalledWith('/inquiry');
  });
});
describe('InquiryForm 시설·키오스크 고장', () => {
  const timeArea = () =>
    screen.queryByRole('group', { name: '언제 그랬나요?' });
  const roomArea = () => screen.getByRole('group', { name: '어느 방인가요?' });
  const relatedArea = () =>
    screen.queryByRole('group', { name: '관련 예약이 있나요?' });

  // 시설 고장은 방, 시간, 관련 예약, 내용 순서다. 앞 단계에 답해야 다음 카드가 열린다.
  it('방, 시간, 관련 예약 순서로 카드가 하나씩 열리고, 마치면 내용 입력칸이 나온다', async () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    expect(within(roomArea()).getByText('필수')).toBeInTheDocument();
    expect(timeArea()).toBeNull();
    expect(relatedArea()).toBeNull();
    expect(writingBox()).toBeNull();

    pickRoom('306호');
    expect(within(roomArea()).getByText('306호')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '방 변경' })).toBeInTheDocument();
    expect(timeArea()).toBeInTheDocument();
    expect(relatedArea()).toBeNull();
    expect(writingBox()).toBeNull();

    skipTime();
    expect(
      within(timeArea()).getByText(UNKNOWN_TIME_LABEL),
    ).toBeInTheDocument();
    expect(
      within(relatedArea()).getByRole('button', { name: CARD_A }),
    ).toBeInTheDocument();
    expect(
      within(relatedArea()).getByRole('button', { name: NO_RESERVATION_LABEL }),
    ).toBeInTheDocument();
    expect(writingBox()).toBeNull();

    skipReservation();
    expect(
      within(relatedArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    typeContent('키오스크가 꺼졌어요');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith({
        category: 'FACILITY',
        content: '키오스크가 꺼졌어요',
        reservationId: null,
        roomId: 1,
        occurredAt: null,
      }),
    );
  });

  // 키오스크 고장은 그 예약의 출석에 걸린다. 관리자가 문의 상세에서 그 예약을 바로 찾도록 고를 수 있게 한다.
  it('관련 예약을 고르면 방과 함께 reservationId 를 보내고, 연결 해제 버튼은 없다', async () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    skipTime();
    pickCard(CARD_A);
    expect(within(relatedArea()).getByText('201호')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '연결 해제' })).toBeNull();
    typeContent('키오스크가 QR 을 못 읽어요');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith({
        category: 'FACILITY',
        content: '키오스크가 QR 을 못 읽어요',
        reservationId: 10,
        roomId: 1,
        occurredAt: null,
      }),
    );
  });

  // 연결 해제 버튼 대신 '변경' 에서 "예약과 관계없음" 을 고른다.
  it('고른 예약은 변경에서 예약과 관계없음을 골라 끊고, 닫기를 누르면 그대로 접힌다', async () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    skipTime();
    pickCard(CARD_A);
    openPicker();
    expect(pickedCardInList()[0]).toHaveAccessibleName(CARD_A);
    closePicker();
    expect(within(relatedArea()).getByText('201호')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '예약 변경' })).toHaveFocus(),
    );
    openPicker();
    skipReservation();
    expect(within(relatedArea()).queryByText('201호')).toBeNull();
    typeContent('키오스크가 꺼졌어요');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({ reservationId: null, roomId: 1 }),
      ),
    );
  });

  it('고른 방은 변경으로 다시 펼치고, 닫기나 다른 방을 고르면 접히며 포커스가 변경으로 간다', async () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '방 변경' })).toHaveFocus(),
    );
    fireEvent.click(screen.getByRole('button', { name: '방 변경' }));
    expect(screen.getByRole('button', { name: '306호' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '306호' })).toHaveFocus(),
    );
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(within(roomArea()).getByText('306호')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '방 변경' })).toHaveFocus(),
    );
    fireEvent.click(screen.getByRole('button', { name: '방 변경' }));
    pickRoom('428호');
    expect(within(roomArea()).getByText('428호')).toBeInTheDocument();
    expect(within(roomArea()).queryByText('306호')).toBeNull();
  });

  it('시간을 비운 채 다음을 누르면 입력하라고 하고, 시각을 넣고 다음을 누르면 ISO 로 보낸다', async () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('428호');
    confirmTime();
    expect(screen.getByRole('alert')).toHaveTextContent(
      OCCURRED_AT_EMPTY_MESSAGE,
    );
    expect(
      screen.getByLabelText(/언제 그랬나요/, { selector: 'input' }),
    ).toBeInvalid();
    expect(relatedArea()).toBeNull();
    const twoHoursAgo = hoursAgo(2);
    setOccurredAt(localValue(twoHoursAgo));
    expect(screen.queryByRole('alert')).toBeNull();
    confirmTime();
    expect(
      screen.queryByLabelText(/언제 그랬나요/, { selector: 'input' }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: '시간 변경' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '시간 변경' })).toHaveFocus(),
    );
    skipReservation();
    typeContent('에어컨');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          roomId: 2,
          occurredAt: twoHoursAgo.toISOString(),
        }),
      ),
    );
  });

  it('시간 모름을 누르면 입력하던 시각을 지우고 발생 시각 없이 보낸다', async () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    setOccurredAt(localValue(hoursAgo(2)));
    skipTime();
    expect(
      within(timeArea()).getByText(UNKNOWN_TIME_LABEL),
    ).toBeInTheDocument();
    skipReservation();
    typeContent('에어컨');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({ roomId: 1, occurredAt: null }),
      ),
    );
  });

  it('발생 시각이 미래거나 30일보다 오래되면 문구를 보이고 다음으로 넘어가지 않으며, 입력에 오류가 연결된다', () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    const input = screen.getByLabelText(/언제 그랬나요/, { selector: 'input' });
    expect(input).not.toBeInvalid();
    setOccurredAt(localValue(new Date(Date.now() + 60 * 60 * 1000)));
    expect(screen.getByRole('alert')).toHaveTextContent(FUTURE_MESSAGE);
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(FUTURE_MESSAGE);
    confirmTime();
    expect(
      screen.getByLabelText(/언제 그랬나요/, { selector: 'input' }),
    ).toBeInTheDocument();
    expect(relatedArea()).toBeNull();
    setOccurredAt(localValue(new Date(Date.now() - 31 * 24 * 60 * 60 * 1000)));
    expect(screen.getByRole('alert')).toHaveTextContent(TOO_OLD_MESSAGE);
    setOccurredAt('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input).not.toBeInvalid();
  });

  // 답한 시간을 '변경' 으로 다시 열어 범위 밖 값을 넣으면 보내기를 막고 이유를 적는다.
  it('답한 시간을 범위 밖으로 바꾸면 보내기 버튼이 꺼지고 옆에 이유가 보인다', () => {
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    setOccurredAt(localValue(hoursAgo(2)));
    confirmTime();
    skipReservation();
    typeContent('에어컨');
    const send = screen.getByRole('button', { name: '문의 보내기' });
    expect(send).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: '시간 변경' }));
    setOccurredAt(localValue(new Date(Date.now() + 60 * 60 * 1000)));
    expect(send).toBeDisabled();
    expect(send).toHaveAccessibleDescription(SUBMIT_REASONS.timeProblem);
  });

  it('방 목록을 불러오는 동안은 로딩 문구만 보이고 내용 입력칸과 제출 버튼이 없다', () => {
    mockRooms({
      data: undefined,
      isPending: true,
    });
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    expect(screen.getByText(ROOMS_LOADING_MESSAGE)).toBeInTheDocument();
    expect(timeArea()).toBeNull();
    expect(writingBox()).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: '문의 보내기',
      }),
    ).toBeNull();
  });

  // 고장난 방에서 하는 신고가 방 목록 조회 실패로 막히면 안 된다. "다시 시도" 는 누르는 순간
  // 로딩 문구로 바뀌어 사라지므로 포커스를 방 카드에 둔다.
  it('방 목록이 실패하거나 비어 있으면 안내와 다시 시도를 보이고 방 없이 다음 단계로 넘어간다', async () => {
    const refetch = vi.fn();
    mockRooms({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    const { unmount } = render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    expect(screen.getByText(ROOMS_UNAVAILABLE_MESSAGE)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(roomArea()).toHaveFocus();
    expect(timeArea()).toBeInTheDocument();
    skipTime();
    skipReservation();
    typeContent('306 키오스크');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          roomId: null,
        }),
      ),
    );
    unmount();
    mockRooms({
      data: [],
    });
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    expect(screen.getByText(ROOMS_UNAVAILABLE_MESSAGE)).toBeInTheDocument();
  });

  // react-query v5 는 재조회가 실패해도 data 를 유지한 채 isError 만 켠다. 목록이 손에 있으면
  // 방 버튼을 그리고 방 선택을 요구한다(피커·문의 내역 목록과 같은 순서).
  it('방 목록 캐시가 있으면 재조회가 실패해도 방 버튼만 보이고 방을 골라야 넘어간다', () => {
    mockRooms({
      isError: true,
    });
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    expect(
      screen.getByRole('button', {
        name: '306호',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(ROOMS_UNAVAILABLE_MESSAGE)).toBeNull();
    expect(timeArea()).toBeNull();
    pickRoom('306호');
    skipTime();
    skipReservation();
    typeContent('에어컨');
    expect(
      screen.getByRole('button', {
        name: '문의 보내기',
      }),
    ).toBeEnabled();
  });
  it('서버가 방을 거절하면(CLIENT-001 roomId) 학생용 문구를 띄우고 방을 다시 고르게 한다', async () => {
    const refetch = vi.fn();
    mockRooms({
      refetch,
    });
    doCreate.mockRejectedValue({
      response: {
        status: 400,
        data: {
          code: 'CLIENT-001',
          errors: [
            {
              field: 'roomId',
              message: '서버 원문',
            },
          ],
        },
      },
    });
    render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    skipTime();
    skipReservation();
    typeContent('에어컨');
    submit();
    await waitFor(() =>
      expect(mockOpenErrorSnackbar).toHaveBeenCalledWith(
        '선택한 방을 찾을 수 없습니다. 목록을 새로 고쳐 주세요.',
        3000,
      ),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', {
        name: '306호',
      }),
    ).toHaveAttribute('aria-pressed', 'false');
    const send = screen.getByRole('button', { name: '문의 보내기' });
    expect(send).toBeDisabled();
    expect(send).toHaveAccessibleDescription(SUBMIT_REASONS.room);
    expect(writingBox()).toHaveValue('에어컨');
  });
});
describe('InquiryForm 기타', () => {
  it('예약을 고르거나 예약과 관계없음으로 답해야 내용 입력칸이 나오고, 관계없음이면 내용만으로 보낸다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    expect(within(reservationArea()).queryByText('필수')).toBeNull();
    expect(writingBox()).toBeNull();
    skipReservation();
    typeContent('예약 시간을 늘려 주세요');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith({
        category: 'ETC',
        content: '예약 시간을 늘려 주세요',
        reservationId: null,
        roomId: null,
        occurredAt: null,
      }),
    );
  });

  it('예약을 고르면 출석 기록은 접혀 있고 선택한 reservationId를 보낸다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    pickCard(CARD_A);
    typeContent('문의합니다');
    expect(screen.getByRole('button', { name: '기록 보기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: 10,
        }),
      ),
    );
  });

  // 연결 해제 버튼 대신 '변경' 에서 "예약과 관계없음" 을 고른다. 쓰던 내용은 남는다.
  it('고른 예약은 변경에서 예약과 관계없음을 골라 끊고, 포커스는 변경으로 간다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    pickCard(CARD_A);
    typeContent('문의합니다');
    expect(screen.queryByRole('button', { name: '연결 해제' })).toBeNull();
    openPicker();
    skipReservation();
    expect(
      within(reservationArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    expect(writingBox()).toHaveValue('문의합니다');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '예약 변경' })).toHaveFocus(),
    );
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: null,
        }),
      ),
    );
  });

  it('기록 보기와 접기는 연결한 예약과 문의 초안을 보존한다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    pickCard(CARD_A);
    typeContent('내 문의');
    fireEvent.click(screen.getByRole('button', { name: '기록 보기' }));
    fireEvent.click(screen.getByRole('button', { name: '기록 접기' }));
    expect(screen.getByRole('textbox', { name: '문의 내용' })).toHaveValue(
      '내 문의',
    );
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({ reservationId: 10 }),
      ),
    );
  });
  it('딥링크로 예약이 확정되면 기타에서도 고른 예약 한 줄과 변경이 보인다', () => {
    mockSearchParamsValue = new URLSearchParams(
      'category=ETC&reservationId=10',
    );
    render(<InquiryForm />);
    expect(screen.getByRole('button', { name: '기록 보기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText('201호')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '예약 변경' }),
    ).toBeInTheDocument();
  });
});
describe('InquiryForm 예약과 관계없음', () => {
  it('누르면 목록이 접혀 관계없음 한 줄과 변경만 남고, 다시 펼치면 그 행이 골라진 채 보이며 닫기로 접는다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    expect(writingBox()).toBeNull();
    skipReservation();
    expect(
      within(reservationArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    expect(
      within(reservationArea()).queryByRole('button', { name: CARD_A }),
    ).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '예약 변경' })).toHaveFocus(),
    );
    typeContent('초안');
    openPicker();
    await waitFor(() => expect(cardsInList()[0]).toHaveFocus());
    expect(
      screen.getByRole('button', { name: NO_RESERVATION_LABEL }),
    ).toHaveAttribute('aria-pressed', 'true');
    closePicker();
    expect(
      within(reservationArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '예약 변경' })).toHaveFocus(),
    );
    openPicker();
    pickCard(CARD_A);
    expect(screen.getByText('201호')).toBeInTheDocument();
    expect(screen.queryByText(NO_RESERVATION_LABEL)).toBeNull();
    expect(writingBox()).toHaveValue('초안');
  });

  // 관계없음은 기타와 시설에서만 뜻이 있다. 출석 이의로 가면 지우고, 쓴 내용이 없으면 입력칸도 닫는다.
  it('누른 뒤 출석으로 바꾸면 목록이 다시 펼쳐지고, 쓴 내용이 없으면 입력칸이 닫힌다', () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    expect(writingBox()).toBeInTheDocument();
    chooseCategory('출석·예약 이의');
    expect(writingBox()).toBeNull();
    expect(
      within(reservationArea()).getByRole('button', { name: CARD_A }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: NO_RESERVATION_LABEL }),
    ).toBeNull();
    chooseCategory('기타');
    expect(
      screen.getByRole('button', { name: NO_RESERVATION_LABEL }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(writingBox()).toBeNull();
  });

  it('기타에서 고른 관계없음은 시설로 바꿔도 남아 방과 시간에 답하면 접힌 채 보인다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    typeContent('에어컨');
    chooseCategory('시설·키오스크 고장');
    pickRoom('306호');
    skipTime();
    expect(
      within(reservationArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'FACILITY',
          reservationId: null,
          roomId: 1,
        }),
      ),
    );
  });
});
describe('InquiryForm 유형 전환', () => {
  // 화면에서 숨긴 값이 제출되면 학생이 보이지도 지울 수도 없는 연결이 생긴다. 고른 예약은 시설에서도
  // 쓰므로 남기고, 시설 밖에서 숨는 방과 시각만 비운다.
  it('예약을 고른 뒤 시설로 바꾸면 방과 시간에 답한 뒤 예약이 보이고, 기타로 돌아가면 방과 시각만 비워진다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    pickCard(CARD_A);
    typeContent('전환 테스트');
    chooseCategory('시설·키오스크 고장');
    expect(
      screen.queryByRole('group', { name: '관련 예약이 있나요?' }),
    ).toBeNull();
    expect(writingBox()).toHaveValue('전환 테스트');
    pickRoom('306호');
    setOccurredAt(localValue(hoursAgo(1)));
    confirmTime();
    expect(within(reservationArea()).getByText('201호')).toBeInTheDocument();
    chooseCategory('기타');
    expect(screen.getByRole('button', { name: '기록 보기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText('201호')).toBeInTheDocument();
    chooseCategory('시설·키오스크 고장');
    expect(
      screen.getByRole('button', {
        name: '306호',
      }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.queryByLabelText(/언제 그랬나요/, { selector: 'input' }),
    ).toBeNull();
    chooseCategory('기타');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith({
        category: 'ETC',
        content: '전환 테스트',
        reservationId: 10,
        roomId: null,
        occurredAt: null,
      }),
    );
  });

  it('출석에서 고른 예약은 기타로 바꿔도 고른 채 남고 그대로 제출된다', async () => {
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    pickCard(CARD_A);
    typeContent('전환 테스트');
    expect(screen.getByText('201호')).toBeInTheDocument();
    chooseCategory('기타');
    expect(screen.getByRole('button', { name: '기록 보기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText('201호')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '예약 변경' }),
    ).toBeInTheDocument();
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ETC',
          reservationId: 10,
        }),
      ),
    );
  });
  it('출석에서 고른 예약은 시설로 바꿔도 남아 방과 함께 제출된다', async () => {
    render(<InquiryForm />);
    chooseCategory('출석·예약 이의');
    pickCard(CARD_A);
    typeContent('전환 테스트');
    chooseCategory('시설·키오스크 고장');
    pickRoom('428호');
    skipTime();
    expect(within(reservationArea()).getByText('201호')).toBeInTheDocument();
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith({
        category: 'FACILITY',
        content: '전환 테스트',
        reservationId: 10,
        roomId: 2,
        occurredAt: null,
      }),
    );
  });
});
describe('InquiryForm 제출 공통', () => {
  it('요청이 진행 중이면 제출 버튼이 비활성 상태다', () => {
    mockSearchParamsValue = new URLSearchParams('category=ETC');
    useCreateInquiry.mockReturnValue({
      mutateAsync: doCreate,
      isPending: true,
    });
    render(<InquiryForm />);
    skipReservation();
    expect(
      screen.getByRole('button', {
        name: '보내는 중',
      }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
  it('제출 버튼을 두 번 눌러도 요청은 한 번만 보낸다', async () => {
    let resolveCreate;
    doCreate.mockReturnValue(
      new Promise(resolve => {
        resolveCreate = resolve;
      }),
    );
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    typeContent('문의합니다');
    await doubleTap(
      screen.getByRole('button', {
        name: '문의 보내기',
      }),
    );
    expect(doCreate).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveCreate({});
    });
  });
  it('내용의 앞뒤 공백을 지워 보낸다', async () => {
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    typeContent('  냉방이 안 돼요  ');
    submit();
    await waitFor(() =>
      expect(doCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          content: '냉방이 안 돼요',
        }),
      ),
    );
  });
  it('세션 만료 오류는 스낵바 없이 조용히 처리한다', async () => {
    doCreate.mockRejectedValue({
      sessionExpired: true,
      response: {
        status: 401,
        data: {
          code: 'AUTH-013',
        },
      },
    });
    render(<InquiryForm />);
    chooseCategory('기타');
    skipReservation();
    typeContent('문의');
    submit();
    await waitFor(() => expect(doCreate).toHaveBeenCalledTimes(1));
    expect(mockOpenErrorSnackbar).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalledWith('/inquiry');
  });
  it('모든 label 의 htmlFor 가 실제 요소를 가리킨다', () => {
    const { container } = render(<InquiryForm />);
    chooseCategory('시설·키오스크 고장');
    const checkLabels = () => {
      const labels = container.querySelectorAll('label[for]');
      expect(labels.length).toBeGreaterThan(0);
      labels.forEach(label => {
        expect(
          container.querySelector(`#${label.getAttribute('for')}`),
        ).not.toBeNull();
      });
    };
    pickRoom('306호');
    checkLabels();
    skipTime();
    skipReservation();
    checkLabels();
    expect(container.querySelector('label[for="content"]')).not.toBeNull();
  });
});
describe('InquiryForm 수정 모드', () => {
  it('문의를 불러오는 동안은 로딩 문구만 보이고 라디오 카드가 없다', () => {
    mockParamsValue = {
      id: '9',
    };
    useMyInquiries.mockReturnValue({
      data: undefined,
      isPending: true,
    });
    render(<InquiryForm />);
    expect(screen.getByText(EDIT_LOADING_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole('radio')).toBeNull();
  });
  it('시설 문의는 방·발생 시각·관련 예약을 답한 채 접어 열고, 바꿔 저장하면 시설 필드를 통째로 보낸다', async () => {
    const occurredAt = hoursAgo(24);
    mockEdit(
      editInquiry({
        inquiryId: 7,
        category: 'FACILITY',
        content: '냉방이 안 됩니다',
        reservationId: null,
        reservationSummary: null,
        roomId: 2,
        roomName: '428',
        occurredAt: occurredAt.toISOString(),
      }),
    );
    render(<InquiryForm />);
    expect(screen.getByRole('combobox', { name: '문의 유형' })).toHaveValue(
      'FACILITY',
    );
    expect(screen.getByRole('textbox', { name: '문의 내용' })).toHaveValue(
      '냉방이 안 됩니다',
    );
    const roomArea = screen.getByRole('group', { name: '어느 방인가요?' });
    expect(within(roomArea).getByText('428호')).toBeInTheDocument();
    const timeArea = screen.getByRole('group', { name: '언제 그랬나요?' });
    expect(
      within(timeArea).getByText(formatLocalDateTime(localValue(occurredAt))),
    ).toBeInTheDocument();
    expect(
      within(reservationArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: '수정하기',
      }),
    ).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: '방 변경' }));
    pickRoom('306호');
    fireEvent.click(screen.getByRole('button', { name: '시간 변경' }));
    expect(
      screen.getByLabelText(/언제 그랬나요/, { selector: 'input' }),
    ).toHaveValue(localValue(occurredAt));
    skipTime();
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith({
        inquiryId: 7,
        category: 'FACILITY',
        content: '냉방이 안 됩니다',
        reservationId: null,
        roomId: 1,
        occurredAt: null,
      }),
    );
    expect(mockOpenSuccessSnackbar).toHaveBeenCalledWith(
      '문의를 수정했습니다.',
      3000,
    );
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry');
  });
  // 수정의 reservationId null 은 기존 연결 유지다. 시설 문의라고 연결을 숨기거나 끊으면 안 된다.
  it('예약이 연결된 시설 문의는 스냅샷과 설명 버튼을 보여주고, 바꾸지 않으면 reservationId 를 null 로, 바꾸면 그 예약을 보낸다', async () => {
    mockEdit(
      editInquiry({
        inquiryId: 7,
        category: 'FACILITY',
        content: '키오스크가 QR 을 못 읽어요',
        roomId: 1,
        roomName: '306',
      }),
    );
    render(<InquiryForm />);
    const area = reservationArea();
    expect(
      within(area).getByText('26.08.05 (수) 10:00–11:00'),
    ).toBeInTheDocument();
    expect(within(area).getByText('201호')).toBeInTheDocument();
    // 설명 문장은 화면에 펼쳐 두지 않고 제목 옆 설명 버튼 뒤에 둔다.
    expect(screen.queryByText(LINKED_RESERVATION_HINT)).toBeNull();
    fireEvent.click(within(area).getByRole('button', { name: '설명' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      LINKED_RESERVATION_HINT,
    );
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith({
        inquiryId: 7,
        category: 'FACILITY',
        content: '키오스크가 QR 을 못 읽어요',
        reservationId: null,
        roomId: 1,
        occurredAt: null,
      }),
    );
    // 제출 래치는 navigate 와 같은 차례에 풀린다. 풀리기 전에 다시 누르면 삼켜진다.
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/inquiry'));
    openPicker();
    pickCard(CARD_B);
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          category: 'FACILITY',
          reservationId: 20,
        }),
      ),
    );
  });
  // 방 목록을 못 받아도 문의에 저장된 방 이름으로 접힌 줄을 그린다.
  it('시설 문의 수정에서 방 목록이 실패하면 저장된 방을 보여 주고 기존 roomId 를 그대로 보낸다', async () => {
    mockRooms({
      data: undefined,
      isPending: false,
      isError: true,
    });
    mockEdit(
      editInquiry({
        inquiryId: 7,
        category: 'FACILITY',
        content: '냉방',
        reservationId: null,
        reservationSummary: null,
        roomId: 2,
        roomName: '428',
      }),
    );
    render(<InquiryForm />);
    expect(
      within(screen.getByRole('group', { name: '어느 방인가요?' })).getByText(
        '428호',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(ROOMS_UNAVAILABLE_MESSAGE)).toBeNull();
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          roomId: 2,
        }),
      ),
    );
  });
  it('시설 문의를 기타로 바꿔 저장하면 방·발생 시각이 null 로 나간다', async () => {
    mockEdit(
      editInquiry({
        inquiryId: 7,
        category: 'FACILITY',
        content: '냉방',
        reservationId: null,
        reservationSummary: null,
        roomId: 2,
        roomName: '428',
        occurredAt: hoursAgo(1).toISOString(),
      }),
    );
    render(<InquiryForm />);
    chooseCategory('기타');
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ETC',
          roomId: null,
          occurredAt: null,
          reservationId: null,
        }),
      ),
    );
  });

  // 포커스 재조회로 같은 문의의 새 객체가 오면(관리자 답변 등) 참조가 바뀐다. 그때마다 서버 값으로
  // 다시 채우면 고치던 내용이 사라진다.
  it('수정 중에 목록이 재조회돼 같은 문의의 새 객체가 와도 입력이 유지된다', () => {
    const base = {
      inquiryId: 7,
      category: 'ETC',
      content: '원문',
      reservationId: null,
      reservationSummary: null,
    };
    mockEdit(editInquiry(base));
    const { rerender } = render(<InquiryForm />);
    typeContent('고친 내용');
    useMyInquiries.mockReturnValue({
      data: [
        editInquiry({
          ...base,
          adminMemo: '관리자 답변',
        }),
      ],
      isPending: false,
    });
    rerender(<InquiryForm />);
    expect(screen.getByRole('textbox', { name: '문의 내용' })).toHaveValue(
      '고친 내용',
    );
  });
  it('예약이 연결된 출석 문의는 스냅샷과 예약 변경을 보여주고, 바꾸지 않으면 reservationId 를 null 로 보낸다', async () => {
    mockEdit(editInquiry());
    render(<InquiryForm />);
    const area = reservationArea();
    expect(
      within(area).getByText('26.08.05 (수) 10:00–11:00'),
    ).toBeInTheDocument();
    expect(within(area).getByText('201호')).toBeInTheDocument();
    expect(
      within(area).getByRole('button', { name: '설명' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: '예약 변경',
      }),
    ).toBeInTheDocument();
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith({
        inquiryId: 9,
        category: 'ATTENDANCE',
        content: '출석이 안 잡혔어요',
        reservationId: null,
        roomId: null,
        occurredAt: null,
      }),
    );
  });
  it('예약 변경에서 고르지 않고 닫으면 아무것도 바뀌지 않고, 고르면 그 예약으로 보내며 되돌리기로 복귀한다', async () => {
    mockEdit(editInquiry());
    render(<InquiryForm />);
    openPicker();
    expect(pickedCardInList()[0]).toHaveAccessibleName(CARD_A);
    // 수정 화면의 기존 연결은 서버가 끊지 못하므로 관계없음 행이 없다.
    expect(
      screen.queryByRole('button', { name: NO_RESERVATION_LABEL }),
    ).toBeNull();
    closePicker();
    expect(screen.getByText('26.08.05 (수) 10:00–11:00')).toBeInTheDocument();
    openPicker();
    pickCard(CARD_B);
    expect(screen.getByText('302호')).toBeInTheDocument();
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: 20,
        }),
      ),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: '되돌리기',
      }),
    );
    expect(screen.getByText('26.08.05 (수) 10:00–11:00')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '되돌리기' })).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: '예약 변경',
        }),
      ).toHaveFocus(),
    );
  });
  // 목록 카드는 그 예약을 보여준다. 수정 화면이 접어 숨기면 학생은 연결을 바꿀 수 있다는 걸 모른다.
  it('예약이 연결된 기타 문의는 그 예약 한 줄로 열리고, 시설을 거쳐 돌아와도 다시 보인다', () => {
    mockEdit(
      editInquiry({
        category: 'ETC',
      }),
    );
    render(<InquiryForm />);
    expect(screen.getByRole('button', { name: '기록 보기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText('26.08.05 (수) 10:00–11:00')).toBeInTheDocument();
    chooseCategory('시설·키오스크 고장');
    chooseCategory('기타');
    expect(screen.getByRole('button', { name: '기록 보기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText('26.08.05 (수) 10:00–11:00')).toBeInTheDocument();
  });
  it('예약 없이 접수한 기타 문의는 예약과 관계없음으로 열리고 내용 입력칸이 보인다', () => {
    mockEdit(
      editInquiry({
        category: 'ETC',
        reservationId: null,
        reservationSummary: null,
      }),
    );
    render(<InquiryForm />);
    expect(
      within(reservationArea()).getByText(NO_RESERVATION_LABEL),
    ).toBeInTheDocument();
    expect(
      within(reservationArea()).queryByRole('button', { name: CARD_A }),
    ).toBeNull();
    expect(writingBox()).toHaveValue('출석이 안 잡혔어요');
  });
  it('예약이 연결된 출석 문의는 처음부터 내용 입력칸이 보이고 목록은 접혀 있다', () => {
    mockEdit(editInquiry());
    render(<InquiryForm />);
    expect(writingBox()).toHaveValue('출석이 안 잡혔어요');
    expect(
      within(reservationArea()).queryByRole('button', { name: CARD_A }),
    ).toBeNull();
  });
  it('스냅샷 없이 예약만 연결된 문의도 빈 상자로 보이지 않는다', () => {
    mockEdit(
      editInquiry({
        reservationId: 10,
        reservationSummary: null,
      }),
    );
    render(<InquiryForm />);
    expect(screen.getByText('연결된 예약')).toBeInTheDocument();
  });
  it('취소된 예약만 남은 문의도 출석 유형으로 수정할 수 있다', async () => {
    mockEdit(
      editInquiry({
        reservationId: null,
      }),
    );
    render(<InquiryForm />);
    expect(screen.getByText('26.08.05 (수) 10:00–11:00')).toBeInTheDocument();
    expect(screen.getByText('201호 · 취소된 예약')).toBeInTheDocument();
    submit();
    await waitFor(() =>
      expect(doUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ATTENDANCE',
          reservationId: null,
        }),
      ),
    );
  });
  it('수정 대상 문의가 캐시에 없으면 목록으로 돌아간다', () => {
    mockParamsValue = {
      id: '999',
    };
    useMyInquiries.mockReturnValue({
      data: [],
      isPending: false,
    });
    render(<InquiryForm />);
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry');
  });
  it('처리 완료된 문의를 수정하려 하면 문구를 보여주고 목록으로 돌려보낸다', async () => {
    mockEdit(
      editInquiry({
        inquiryId: 3,
        category: 'ETC',
        content: '내용',
        reservationId: null,
        reservationSummary: null,
      }),
    );
    doUpdate.mockRejectedValue({
      response: {
        status: 400,
        data: {
          code: 'INQUIRY-003',
          message: '서버 원문',
        },
      },
    });
    render(<InquiryForm />);
    submit();
    await waitFor(() =>
      expect(mockOpenErrorSnackbar).toHaveBeenCalledWith(
        '처리 완료된 문의는 수정하거나 삭제할 수 없습니다.',
        3000,
      ),
    );
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry');
  });
});
