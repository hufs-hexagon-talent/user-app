import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient } from './client';

// { verificationCode, expiresAt } 를 그대로 돌려준다. expiresAt 은 서버 OTP 유효 시간
// 기준이라 화면이 30초 카운트다운과 별개로 진짜 만료를 판정하는 데 쓴다.
export const fetchOtp = async reservationId => {
  const otp_response = await apiClient.post('/check-in/otp', { reservationId });
  return otp_response.data.data;
};

// 서버가 이 예약에는 QR 을 줄 수 없다고 답한 경우다(412 RESERVATION-005). 출석을 마쳤거나,
// 관리자가 상태를 확정했거나, 예약이 끝났을 때 이렇게 답한다. 통신 실패와 달리 다시 요청해도 결과가 같다.
export const isQrRefused = error => {
  const code = error?.response?.data?.code;
  return typeof code === 'string' && code.trim() === 'RESERVATION-005';
};

export const useOtp = reservationId =>
  useQuery({
    queryKey: ['otp', reservationId],
    queryFn: () => fetchOtp(reservationId),
    // 거절은 다시 요청해도 같으므로 재시도하지 않는다. 그 밖의 실패는 기본값(3번)대로 재시도한다.
    retry: (failureCount, error) => !isQrRefused(error) && failureCount < 3,
  });

// 체크인 하기
export const useCheckIn = () => {
  return useMutation({
    mutationFn: async ({ verificationCode, roomId }) => {
      const check_in_res = await apiClient.post('/check-in', {
        verificationCode,
        roomId,
      });
      return check_in_res.data;
    },
  });
};

export const useReservationScans = reservationId =>
  useQuery({
    queryKey: ['reservation-scans', reservationId],
    queryFn: async () =>
      (await apiClient.get(`/check-in/reservations/${reservationId}`)).data
        .data,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
