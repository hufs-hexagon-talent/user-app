import { vi } from 'vitest';
const { mockUseOtp, mockUseUserReservation } = vi.hoisted(() => {
  const mockUseOtp = vi.fn();
  const mockUseUserReservation = vi.fn();
  return {
    mockUseOtp,
    mockUseUserReservation,
  };
});
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OtpRoute, { ReservationQrCode } from './OtpPage';
const OtpPage = () => <ReservationQrCode reservation={RESERVATION} />;
vi.mock('qrcode.react', () => ({
  __esModule: true,
  default: ({ value }) => <div data-testid="qr">{value}</div>,
}));
vi.mock('../../api/user.api', () => ({
  useMyInfo: () => ({
    data: {
      name: '학생',
    },
  }),
}));
vi.mock('../../api/checkin.api', async importOriginal => ({
  ...(await importOriginal()),
  useOtp: reservationId => mockUseOtp(reservationId),
}));
vi.mock('../../api/reservation.api', () => ({
  useUserReservation: () => mockUseUserReservation(),
}));
const T0 = Date.UTC(2026, 7, 28, 1, 0, 0);
const RESERVATION = {
  reservationId: 1,
  roomName: '306',
  partitionNumber: '1',
  reservationStartTime: T0,
  reservationEndTime: T0 + 3600000,
  reservationState: 'NOT_VISITED',
};
const TTL_MS = 300_000;
const otpAt = (receivedAt, code) => ({
  verificationCode: code,
  expiresAt: new Date(receivedAt + TTL_MS).toISOString(),
});
const queryState = overrides => ({
  data: undefined,
  refetch: vi.fn(),
  dataUpdatedAt: 0,
  isPending: false,
  isError: false,
  isFetching: false,
  ...overrides,
});
const renderWith = state => {
  mockUseOtp.mockReturnValue(state);
  return render(<OtpPage />);
};
const advance = ms => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
// 서버가 응답으로 거절한 오류. axios 오류와 같은 모양이다.
const refusal = code => ({
  response: {
    status: 412,
    data: {
      code,
    },
  },
});
const reservationQuery = overrides => ({
  data: [RESERVATION],
  refetch: vi.fn(),
  isPending: false,
  isError: false,
  isFetching: false,
  ...overrides,
});
const renderRoute = (path = '/otp?reservationId=1') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <OtpRoute />
    </MemoryRouter>,
  );
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  mockUseOtp.mockReset();
  mockUseUserReservation.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});
describe('OtpPage', () => {
  it('처음 불러오는 동안은 QR 대신 불러오는 중을 보여 준다', () => {
    renderWith(
      queryState({
        isPending: true,
        isFetching: true,
      }),
    );
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(screen.getByText('QR 을 불러오는 중입니다')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('QR 을 받으면 30초부터 1초씩 센다', () => {
    renderWith(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
      }),
    );
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
    expect(screen.getByText('30초 남았습니다')).toBeInTheDocument();
    advance(1000);
    expect(screen.getByText('29초 남았습니다')).toBeInTheDocument();
    advance(28_000);
    expect(screen.getByText('1초 남았습니다')).toBeInTheDocument();
  });
  it('30초가 되면 새 QR 을 요청하고, 응답이 올 때까지 이전 QR 을 그대로 둔다', () => {
    const refetch = vi.fn();
    const { rerender } = renderWith(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        refetch,
      }),
    );
    advance(30_000);
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
    expect(
      screen.queryByText('QR 이 만료되었습니다. 다시 발급받아 주세요.'),
    ).toBeNull();
    expect(screen.queryByText('QR 을 불러오는 중입니다')).toBeNull();

    // 재조회 중(느린 네트워크)에도 이전 QR 은 그대로다.
    mockUseOtp.mockReturnValue(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        refetch,
        isFetching: true,
      }),
    );
    rerender(<OtpPage />);
    advance(3_000);
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
    expect(
      screen.getByText('QR 을 다시 발급하는 중입니다'),
    ).toBeInTheDocument();
  });
  it('새 QR 이 오면 바로 바꾸고 카운트다운을 30초부터 다시 센다', () => {
    const { rerender } = renderWith(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
      }),
    );
    advance(31_500);
    const receivedAt = T0 + 31_500;
    mockUseOtp.mockReturnValue(
      queryState({
        data: otpAt(receivedAt, 'otp-2'),
        dataUpdatedAt: receivedAt,
      }),
    );
    rerender(<OtpPage />);
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-2');
    expect(screen.getByText('30초 남았습니다')).toBeInTheDocument();
    advance(1000);
    expect(screen.getByText('29초 남았습니다')).toBeInTheDocument();
  });

  // 서버 OTP 유효 시간은 300초, 재조회는 30초마다. 재조회가 실패했다고 아직 4분 넘게 유효한
  // QR 을 지우면 문 앞의 학생이 대면 출석에 쓸 수 있던 수단을 잃는다.
  it('재조회에 실패해도 유효한 이전 QR 은 그대로 보여 주고 다시 시도를 함께 둔다', () => {
    const refetch = vi.fn();
    renderWith(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        refetch,
        isError: true,
      }),
    );
    advance(31_000);
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
    expect(screen.getByRole('status')).toHaveTextContent(
      '새 QR 을 받지 못했습니다. 지금 QR 은 4분 뒤까지 쓸 수 있어요.',
    );
    expect(screen.queryByText('QR 을 다시 발급하는 중입니다')).toBeNull();
    expect(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    ).toBeEnabled();
    // 실패했을 때는 자동으로 반복하지 않는다.
    expect(refetch).not.toHaveBeenCalled();
  });
  it('실패 뒤 다시 시도하는 동안에는 버튼을 잠그고 QR 은 유지한다', () => {
    renderWith(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        isError: true,
        isFetching: true,
      }),
    );
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
    expect(
      screen.getByRole('button', {
        name: '다시 발급하는 중',
      }),
    ).toBeDisabled();
  });
  it('실패한 채 유효 시간이 다 지나면 QR 을 감추고 다시 시도만 남긴다', () => {
    renderWith(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        isError: true,
      }),
    );
    advance(TTL_MS + 1_000);
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    ).toBeEnabled();
  });
  it('보여 줄 QR 없이 실패하면 실패 문구와 다시 시도를 보여 준다', () => {
    renderWith(
      queryState({
        isError: true,
      }),
    );
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(screen.getByText('QR 을 불러오지 못했습니다')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    ).toBeEnabled();
  });
  it('기기 시계가 서버보다 앞서 expiresAt 이 지나 보여도 방금 받은 QR 은 그린다', () => {
    renderWith(
      queryState({
        // 서버 시계가 기기보다 10분 느린 상황: expiresAt 이 이미 과거로 온다
        data: otpAt(T0 - 600_000, 'otp-new'),
        dataUpdatedAt: T0,
      }),
    );
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-new');
  });
  it('유효 시간(5분) 동안 재조회에 실패한 QR 은 감추고 만료로 안내한다', () => {
    renderWith(
      queryState({
        data: otpAt(T0 - TTL_MS - 1000, 'otp-old'),
        dataUpdatedAt: T0 - TTL_MS - 1000,
      }),
    );
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(
      screen.getByText('QR 이 만료되었습니다. 다시 발급받아 주세요.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    ).toBeEnabled();
  });
});

// 출석을 마친 예약은 서버가 새 QR 을 주지 않는다(412 RESERVATION-005). 통신 실패와 달리 화면의 QR 은
// 더 쓸 일이 없으므로 "새 QR 을 받지 못했습니다" 로 안내하지 않고 예약 상태를 다시 읽는다.
describe('서버가 QR 발급을 거절했을 때', () => {
  it('QR 과 실패 안내를 감추고 예약 상태를 다시 읽게 알린다', () => {
    const onRefused = vi.fn();
    mockUseOtp.mockReturnValue(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        isError: true,
        error: refusal('RESERVATION-005'),
      }),
    );
    render(
      <ReservationQrCode reservation={RESERVATION} onRefused={onRefused} />,
    );
    advance(31_000);
    expect(onRefused).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull();
    expect(
      screen.getByText('예약 상태를 확인하는 중입니다'),
    ).toBeInTheDocument();
  });

  it('응답 없이 실패했거나 다른 코드로 실패하면 거절로 보지 않는다', () => {
    const onRefused = vi.fn();
    for (const error of [
      new Error('Network Error'),
      { response: { status: 500, data: { code: 'SYS-001' } } },
      refusal('RESERVATION-001'),
    ]) {
      mockUseOtp.mockReturnValue(
        queryState({
          data: otpAt(T0, 'otp-1'),
          dataUpdatedAt: T0,
          isError: true,
          error,
        }),
      );
      const view = render(
        <ReservationQrCode reservation={RESERVATION} onRefused={onRefused} />,
      );
      expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
      expect(screen.getByRole('status')).toHaveTextContent(
        '새 QR 을 받지 못했습니다.',
      );
      view.unmount();
    }
    expect(onRefused).not.toHaveBeenCalled();
  });

  it('출석한 예약이면 출석이 완료됐다고 알린다', async () => {
    let finishRefetch;
    const refetch = vi.fn(
      () =>
        new Promise(resolve => {
          finishRefetch = resolve;
        }),
    );
    mockUseOtp.mockReturnValue(
      queryState({
        data: otpAt(T0, 'otp-1'),
        dataUpdatedAt: T0,
        isError: true,
        error: refusal('RESERVATION-005'),
      }),
    );
    mockUseUserReservation.mockReturnValue(reservationQuery({ refetch }));
    renderRoute();
    // 거절을 알자마자 QR 화면을 닫고 내 예약을 다시 읽는다. 다 읽기 전에는 결과를 단정하지 않는다.
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(
      screen.getByText('예약 상태를 확인하는 중입니다.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('이 예약의 QR을 열 수 없어요')).toBeNull();

    mockUseUserReservation.mockReturnValue(
      reservationQuery({
        refetch,
        data: [{ ...RESERVATION, reservationState: 'VISITED' }],
      }),
    );
    await act(async () => {
      finishRefetch();
    });
    expect(screen.getByText('출석이 완료된 예약이에요')).toBeInTheDocument();
    expect(screen.queryByTestId('qr')).toBeNull();
    expect(screen.queryByText(/새 QR 을 받지 못했습니다/)).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('출석한 예약이 아니면 QR 을 열 수 없다고 알리고 QR 화면으로 돌아가지 않는다', async () => {
    mockUseOtp.mockReturnValue(
      queryState({
        isError: true,
        error: refusal('RESERVATION-005'),
      }),
    );
    // 관리자가 상태를 확정한 예약은 다시 읽어도 목록에서는 열 수 있는 예약으로 보인다.
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ refetch: vi.fn(() => Promise.resolve()) }),
    );
    renderRoute();
    await act(async () => {});
    expect(
      screen.getByText('이 예약의 QR을 열 수 없어요'),
    ).toBeInTheDocument();
    expect(screen.queryByText('QR 을 불러오지 못했습니다')).toBeNull();
    expect(screen.queryByText('예약 상태를 확인하는 중입니다')).toBeNull();
  });

  it('예약을 다시 읽지 못하면 그 사실을 알리고 다시 시도를 둔다', async () => {
    mockUseOtp.mockReturnValue(
      queryState({
        isError: true,
        error: refusal('RESERVATION-005'),
      }),
    );
    const refetch = vi.fn(() => Promise.resolve());
    mockUseUserReservation.mockReturnValue(reservationQuery({ refetch }));
    renderRoute();
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ refetch, isError: true }),
    );
    await act(async () => {});
    expect(screen.getByText('예약을 불러오지 못했습니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
    expect(screen.queryByTestId('qr')).toBeNull();
  });

  it('출석한 예약의 주소로 바로 들어와도 출석이 완료됐다고 알린다', () => {
    mockUseUserReservation.mockReturnValue(
      reservationQuery({
        data: [{ ...RESERVATION, reservationState: 'VISITED' }],
      }),
    );
    renderRoute();
    expect(screen.getByText('출석이 완료된 예약이에요')).toBeInTheDocument();
    expect(mockUseOtp).not.toHaveBeenCalled();
  });
});

// 예약 목록 없이 QR 을 바로 여는 /otp. 서버는 QR 로 학생을 확인하고, 찍힌 시각에 그 호실에서
// 출석 가능한(시작 15분 전부터 종료 시각까지) 그 학생의 미출석 예약을 모두 출석 처리한다.
describe('주소에 예약 번호 없이 출석 QR 을 열 때', () => {
  const MIN = 60_000;
  const booking = (reservationId, startMin, endMin, over = {}) => ({
    reservationId,
    roomName: '306',
    partitionNumber: '1',
    reservationStartTime: new Date(T0 + startMin * MIN).toISOString(),
    reservationEndTime: new Date(T0 + endMin * MIN).toISOString(),
    reservationState: 'NOT_VISITED',
    ...over,
  });
  // 306호 연속 예약. 앞 예약은 10분 뒤에 끝나고 뒤 예약은 10분 뒤에 시작해서, 지금은 두 예약 모두 출석할 수 있다.
  const ending = booking(11, -110, 10);
  const next = booking(12, 10, 130);
  const later = booking(13, 180, 240, { roomName: '428' });
  const attended = booking(10, -230, -110, { reservationState: 'VISITED' });
  const issued = code =>
    queryState({ data: otpAt(T0, code), dataUpdatedAt: T0 });
  const lastOtpTarget = () => mockUseOtp.mock.calls.at(-1)[0];

  it('예약을 고르게 하지 않고 시작이 가장 이른 예약의 QR 을 열고, 함께 출석될 예약을 QR 위에 보여 준다', () => {
    mockUseOtp.mockReturnValue(issued('otp-1'));
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ data: [later, next, attended, ending] }),
    );
    renderRoute('/otp');
    expect(lastOtpTarget()).toBe(11);
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-1');
    expect(screen.getByText('아래 예약이 함께 출석됩니다.')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByText('306-1')).toHaveLength(2);
    expect(screen.queryByText('428-1')).toBeNull();
    expect(screen.queryByText('다른 예약 선택')).toBeNull();
    expect(screen.queryByRole('link', { name: '내 예약 조회' })).toBeNull();
  });

  it('QR 이 가리키던 예약이 끝나면 다음 예약의 QR 로 바꾼다', () => {
    mockUseOtp.mockReturnValue(issued('otp-1'));
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ data: [ending, next] }),
    );
    renderRoute('/otp');
    expect(lastOtpTarget()).toBe(11);
    advance(10 * MIN + 1000);
    expect(lastOtpTarget()).toBe(12);
    expect(screen.queryByText('아래 예약이 함께 출석됩니다.')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('출석 가능 시간이 열린 예약이 없으면 다음 예약의 QR 을 열고 언제부터 출석할 수 있는지 알린다', () => {
    mockUseOtp.mockReturnValue(issued('otp-1'));
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ data: [later] }),
    );
    renderRoute('/otp');
    expect(lastOtpTarget()).toBe(13);
    expect(screen.getByText('428-1')).toBeInTheDocument();
    expect(
      screen.getByText('시작 15분 전부터 출석할 수 있습니다.'),
    ).toBeInTheDocument();
  });

  it('출석할 수 있는 예약의 호실이 다르면 QR 을 댄 호실의 예약만 출석된다고 알린다', () => {
    mockUseOtp.mockReturnValue(issued('otp-1'));
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ data: [ending, { ...next, roomName: '428' }] }),
    );
    renderRoute('/otp');
    expect(
      screen.getByText('QR 을 댄 호실의 예약이 출석됩니다.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('서버가 QR 발급을 거절하면 그 예약을 빼고 다음 예약의 QR 을 연다', async () => {
    mockUseOtp.mockImplementation(reservationId =>
      reservationId === 11
        ? queryState({ isError: true, error: refusal('RESERVATION-005') })
        : issued('otp-next'),
    );
    const refetch = vi.fn(() => Promise.resolve());
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ refetch, data: [ending, next] }),
    );
    renderRoute('/otp');
    await act(async () => {});
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(lastOtpTarget()).toBe(12);
    expect(screen.getByTestId('qr')).toHaveTextContent('otp-next');
  });

  it('거절된 예약이 출석으로 바뀌었고 남은 예약이 없으면 출석이 완료됐다고 알린다', async () => {
    mockUseOtp.mockReturnValue(
      queryState({ isError: true, error: refusal('RESERVATION-005') }),
    );
    let finishRefetch;
    const refetch = vi.fn(
      () =>
        new Promise(resolve => {
          finishRefetch = resolve;
        }),
    );
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ refetch, data: [ending] }),
    );
    renderRoute('/otp');
    expect(
      screen.getByText('예약 상태를 확인하는 중입니다.'),
    ).toBeInTheDocument();
    mockUseUserReservation.mockReturnValue(
      reservationQuery({
        refetch,
        data: [{ ...ending, reservationState: 'VISITED' }],
      }),
    );
    await act(async () => {
      finishRefetch();
    });
    expect(screen.getByText('출석이 완료되었어요')).toBeInTheDocument();
    expect(screen.queryByTestId('qr')).toBeNull();
  });

  it('열 수 있는 예약이 없으면 지금 출석할 예약이 없다고 알리고 내 예약 조회 링크는 두지 않는다', () => {
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ data: [attended] }),
    );
    renderRoute('/otp');
    expect(screen.getByText('지금 출석할 예약이 없어요')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '내 예약 조회' })).toBeNull();
    expect(mockUseOtp).not.toHaveBeenCalled();
  });

  it('내 예약 조회에서 고른 예약의 QR 이어도 지금 함께 출석될 예약을 보여 준다', () => {
    mockUseOtp.mockReturnValue(issued('otp-1'));
    mockUseUserReservation.mockReturnValue(
      reservationQuery({ data: [ending, later] }),
    );
    renderRoute('/otp?reservationId=13');
    expect(lastOtpTarget()).toBe(13);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(
      screen.getByText('시작 15분 전부터 출석할 수 있습니다.'),
    ).toBeInTheDocument();
  });
});
