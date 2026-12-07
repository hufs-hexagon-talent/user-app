import { useMutation, useQuery } from '@tanstack/react-query';

import { queryClient } from '../queryClient';
import { MAX_ATTACHMENTS } from '../pages/inquiry/attachmentLimits';

import { apiClient } from './client';

// 문의 내역 조회
export const fetchMyInquiries = async () => {
  const response = await apiClient.get('/inquiries/me');
  return response.data.data.inquiryInfoResponses;
};

export const useMyInquiries = () =>
  useQuery({
    queryKey: ['inquiries', 'me'],
    queryFn: fetchMyInquiries,
  });

export const useAttendanceProcess = (reservationId, enabled = true) =>
  useQuery({
    queryKey: ['attendance-process', reservationId],
    queryFn: async ({ signal }) => {
      const response = await apiClient.get(
        `/reservations/${reservationId}/attendance-process`,
        { signal },
      );
      return response.data.data;
    },
    enabled: enabled && reservationId != null,
    retry: false,
  });

// 성공이든 실패든 목록을 다시 읽어야 화면이 실제 상태를 따라간다. 프로미스를 반환해야
// mutateAsync 가 재조회까지 기다린다 — 그래야 접수 직후 목록 화면이 stale 캐시를 먼저 그리지 않는다.
const invalidateMyInquiries = () =>
  queryClient.invalidateQueries({ queryKey: ['inquiries', 'me'] });

// 문의 접수
export const useCreateInquiry = () =>
  useMutation({
    mutationFn: async ({
      category,
      content,
      reservationId,
      roomId,
      occurredAt,
    }) => {
      const response = await apiClient.post('/inquiries', {
        category,
        content,
        reservationId,
        // 시설 문의만 값이 있다. 수정에서 roomId·occurredAt 는 교체(null = 지움), reservationId 는 유지다.
        roomId,
        occurredAt,
      });
      return response.data;
    },
    onSettled: invalidateMyInquiries,
  });

// 문의 수정 (OPEN 상태에서만 가능 — 서버가 INQUIRY-003 으로 막는다)
export const useUpdateInquiry = () =>
  useMutation({
    mutationFn: async ({
      inquiryId,
      category,
      content,
      reservationId,
      roomId,
      occurredAt,
    }) => {
      const response = await apiClient.patch(`/inquiries/me/${inquiryId}`, {
        category,
        content,
        reservationId,
        roomId,
        occurredAt,
      });
      return response.data;
    },
    onSettled: invalidateMyInquiries,
  });

// 문의 삭제
export const useDeleteInquiry = () =>
  useMutation({
    mutationFn: async inquiryId => {
      const response = await apiClient.delete(`/inquiries/me/${inquiryId}`);
      return response.data;
    },
    onSettled: invalidateMyInquiries,
  });

// ── 문의 사진 ──

// 사진은 서버 처리가 아니라 전송이 긴 요청이다. 공통 15초로는 느린 LTE 에서 끊긴다. 앞단 nginx 의 60초와
// 같은 자리에서 끊는다(엑셀 내보내기의 요청별 timeout 이 선례).
export const ATTACHMENT_TIMEOUT_MS = 60000;

// 응답에 attachments 배열이 있으면 사진 API 가 있는 서버다. 사진 API 가 없는 옛 서버(배포 순서가 뒤바뀌거나
// API 를 되돌린 경우)에서는 올리기 UI 를 감추고 사진 요청을 보내지 않는다. 접수 응답의 data, 목록 원소,
// 수정 대상 문의에 쓴다.
export const hasAttachmentSupport = value => Array.isArray(value?.attachments);

// Content-Type 은 직접 넣지 않는다. FormData 면 axios 가 헤더를 비워 브라우저가 boundary 를 붙인다.
// 401 갱신 뒤 재시도(client.js)는 같은 FormData 를 다시 보낸다.
export const uploadInquiryAttachment = async (inquiryId, blob, fileName) => {
  const form = new FormData();
  form.append('file', blob, fileName);
  const response = await apiClient.post(
    `/inquiries/me/${inquiryId}/attachments`,
    form,
    { timeout: ATTACHMENT_TIMEOUT_MS },
  );
  return response.data;
};

export const deleteInquiryAttachment = async (inquiryId, attachmentId) => {
  const response = await apiClient.delete(
    `/inquiries/me/${inquiryId}/attachments/${attachmentId}`,
  );
  return response.data;
};

// <img src> 로 API 주소를 쓰지 않는다. access 쿠키가 만료되면 <img> 는 갱신 인터셉터를 타지 못한다.
export const fetchInquiryAttachmentBlob = async (inquiryId, attachmentId) => {
  const response = await apiClient.get(
    `/inquiries/me/${inquiryId}/attachments/${attachmentId}`,
    { responseType: 'blob', timeout: ATTACHMENT_TIMEOUT_MS },
  );
  return response.data;
};

// 키를 ['inquiries','me'] 밖에 둔다. 그 아래면 invalidateMyInquiries 가 접두 일치로 사진까지 다시 받는다.
// 사진 id 는 다시 쓰이지 않아 내용이 바뀌지 않으므로 staleTime 은 무한이다. 로그아웃·세션 만료의
// queryClient.clear() 가 받은 Blob 도 지운다.
export const inquiryAttachmentKey = (inquiryId, attachmentId) => [
  'inquiryAttachment',
  inquiryId,
  attachmentId,
];

// 응답 본문이 Blob 이라 오류 코드는 읽지 않는다. 응답이 없거나 5xx 일 때만 한 번 더 받는다.
const retryAttachmentBlob = (failureCount, error) =>
  failureCount < 1 && (!error?.response || error.response.status >= 500);

export const useInquiryAttachmentBlob = (inquiryId, attachmentId) =>
  useQuery({
    queryKey: inquiryAttachmentKey(inquiryId, attachmentId),
    queryFn: () => fetchInquiryAttachmentBlob(inquiryId, attachmentId),
    enabled: inquiryId != null && attachmentId != null,
    staleTime: Infinity,
    retry: retryAttachmentBlob,
  });

const errorCode = error => {
  const code = error?.response?.data?.code;
  return typeof code === 'string' ? code.trim() : null;
};

// 이 오류가 나면 남은 사진도 같은 이유로 실패한다. 남은 장을 보내지 않고 실패로 센다.
// CLIENT-001 은 넣지 않는다 — 첨부 API 는 문의 없음을 404 INQUIRY-001 로만 내므로 그 장만의 문제다.
// INQUIRY-012(문의 한 건의 저장본 용량 합계)도 넣지 않는다. 장수와 달리 바이트라 더 작은 다음 장은 들어갈 수 있다.
// 서버는 저장본이 올린 파일보다 커지지 않게 품질을 낮춰 가며 다시 쓰므로, 우리 화면이 줄인 3장은 보통 합계 안에 든다.
// 다른 경로로 올린 큰 사진이 섞였거나, 드물게 다시 쓴 결과가 올린 것보다 클 때 난다.
export const ATTACHMENT_FATAL_CODES = [
  'INQUIRY-001',
  'INQUIRY-003',
  'INQUIRY-008',
  'AUTH-002',
];

export const isFatalAttachmentError = error => {
  if (error?.sessionExpired) return true;
  const status = error?.response?.status;
  if (status === 401 || status === 403) return true;
  return ATTACHMENT_FATAL_CODES.includes(errorCode(error));
};

// 지우려던 사진이 이미 없으면(다른 탭에서 지움) 목표 상태와 같으므로 성공으로 친다.
// INQUIRY-001(문의가 사라짐)은 성공이 아니다 — 뒤따르는 업로드가 모두 실패한다.
const isAlreadyDeleted = error => errorCode(error) === 'INQUIRY-010';

// 사진 저장 순서(설계 D6). 옛 사진을 새 사진 없이 잃지 않게 한다.
// 1. 3장을 넘게 되는 만큼만 지우기를 먼저 보낸다.
// 2. 새 사진을 한 장씩 올린다. 2xx 는 모두 성공이다(200 은 같은 사진이 이미 있을 때).
// 3. 치명 오류면 멈추고 남은 장을 실패로 센다.
// 4. 올리기가 모두 성공했을 때만 나머지 지우기를 보낸다. 아니면 지우지 않고 keptDeletes 로 센다.
// reject 하지 않는다. 부분 실패는 결과로 돌려주고 화면이 안내한다.
export const saveInquiryAttachments = async ({
  inquiryId,
  existingCount,
  deletes = [],
  uploads = [],
  onProgress,
}) => {
  const result = {
    uploaded: 0,
    deleted: 0,
    failedUploads: [],
    failedDeletes: [],
    keptDeletes: 0,
    stopped: false,
  };
  let stopError = null;

  const runDelete = async attachmentId => {
    try {
      await deleteInquiryAttachment(inquiryId, attachmentId);
      result.deleted += 1;
    } catch (error) {
      if (isAlreadyDeleted(error)) {
        result.deleted += 1;
        return;
      }
      result.failedDeletes.push({ attachmentId, error });
      if (isFatalAttachmentError(error)) stopError = error;
    }
  };

  // 3장이 찬 문의에서 바꿔 끼울 때만 0보다 크다. 사진 영역이 남은 칸만큼만 받으므로 보통 min 에 걸리지 않는다.
  const preCount = Math.min(
    deletes.length,
    Math.max(0, existingCount + uploads.length - MAX_ATTACHMENTS),
  );
  // 보내지 못한 지우기는 모두 keptDeletes 다. 먼저 지우기가 치명 아닌 오류로 실패하면 그 칸을 쓰려던
  // 업로드는 서버가 INQUIRY-008 로 막고, 그 코드에서 멈춘다.
  const unsent = [];
  for (const attachmentId of deletes.slice(0, preCount)) {
    if (stopError) unsent.push(attachmentId);
    else await runDelete(attachmentId);
  }

  for (const [index, upload] of uploads.entries()) {
    if (stopError) {
      result.failedUploads.push({ index, error: stopError });
      continue;
    }
    onProgress?.({ current: index + 1, total: uploads.length });
    try {
      await uploadInquiryAttachment(inquiryId, upload.blob, upload.fileName);
      result.uploaded += 1;
    } catch (error) {
      result.failedUploads.push({ index, error });
      if (isFatalAttachmentError(error)) stopError = error;
    }
  }

  const uploadsFailed = result.failedUploads.length > 0;
  for (const attachmentId of deletes.slice(preCount)) {
    if (stopError || uploadsFailed) unsent.push(attachmentId);
    else await runDelete(attachmentId);
  }

  result.keptDeletes = unsent.length;
  result.stopped = stopError != null;
  return result;
};

export const useSaveInquiryAttachments = () =>
  useMutation({
    mutationFn: saveInquiryAttachments,
    onSettled: invalidateMyInquiries,
  });
