import { vi } from 'vitest';
import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { queryClient } from '../queryClient';
import { apiClient } from './client';
import {
  fetchInquiryAttachmentBlob,
  hasAttachmentSupport,
  isFatalAttachmentError,
  uploadInquiryAttachment,
  useCreateInquiry,
  useDeleteInquiry,
  useInquiryAttachmentBlob,
  useSaveInquiryAttachments,
  useUpdateInquiry,
} from './inquiry.api';
vi.mock('./client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));
const wrapper = ({ children }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
const flush = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

// 폼이 계산한 방·발생 시각이 요청 본문에서 조용히 사라지면 화면은 오류 없이 방 없는 시설 문의를 만든다.
describe('요청 본문', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    apiClient.post.mockResolvedValue({
      data: {},
    });
    apiClient.patch.mockResolvedValue({
      data: {},
    });
  });
  afterEach(() => vi.restoreAllMocks());
  it('접수는 category·content·reservationId·roomId·occurredAt 다섯 필드를 보낸다', async () => {
    const { result } = renderHook(() => useCreateInquiry(), {
      wrapper,
    });
    await act(async () => {
      await result.current.mutateAsync({
        category: 'FACILITY',
        content: 'x',
        reservationId: null,
        roomId: 1,
        occurredAt: '2026-09-05T04:40:00.000Z',
      });
    });
    expect(apiClient.post).toHaveBeenCalledWith('/inquiries', {
      category: 'FACILITY',
      content: 'x',
      reservationId: null,
      roomId: 1,
      occurredAt: '2026-09-05T04:40:00.000Z',
    });
  });
  it('수정도 같은 다섯 필드를 보낸다', async () => {
    const { result } = renderHook(() => useUpdateInquiry(), {
      wrapper,
    });
    await act(async () => {
      await result.current.mutateAsync({
        inquiryId: 7,
        category: 'ETC',
        content: 'y',
        reservationId: null,
        roomId: null,
        occurredAt: null,
      });
    });
    expect(apiClient.patch).toHaveBeenCalledWith('/inquiries/me/7', {
      category: 'ETC',
      content: 'y',
      reservationId: null,
      roomId: null,
      occurredAt: null,
    });
  });
});

// 접수·수정·삭제 뒤 목록 화면으로 가는데, 재조회가 끝나기 전에 도착하면 stale 캐시(첫 문의면 0건)가
// 먼저 그려진다. mutateAsync 가 무효화(재조회)까지 기다려야 목록이 최신인 채로 도착한다.
describe.each([
  [
    'useCreateInquiry',
    useCreateInquiry,
    'post',
    {
      category: 'ETC',
      content: 'x',
      reservationId: null,
    },
  ],
  [
    'useUpdateInquiry',
    useUpdateInquiry,
    'patch',
    {
      inquiryId: 1,
      category: 'ETC',
      content: 'x',
      reservationId: null,
    },
  ],
  ['useDeleteInquiry', useDeleteInquiry, 'delete', 1],
  [
    'useSaveInquiryAttachments',
    useSaveInquiryAttachments,
    'post',
    {
      inquiryId: 1,
      existingCount: 0,
      uploads: [{ blob: new Blob(['a']), fileName: 'photo-1.jpg' }],
    },
  ],
])('%s', (_, useHook, method, arg) => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient[method].mockResolvedValue({
      data: {},
    });
  });
  it('mutateAsync 는 문의 내역 캐시 무효화가 끝난 뒤에 해소된다', async () => {
    let finishInvalidate;
    const invalidate = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation(
        () =>
          new Promise(resolve => {
            finishInvalidate = resolve;
          }),
      );
    const { result } = renderHook(() => useHook(), {
      wrapper,
    });
    let settled = false;
    let mutation;
    await act(async () => {
      mutation = result.current.mutateAsync(arg).then(() => {
        settled = true;
      });
    });
    await flush();
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['inquiries', 'me'],
    });
    expect(settled).toBe(false);
    await act(async () => {
      finishInvalidate();
      await mutation;
    });
    expect(settled).toBe(true);
    invalidate.mockRestore();
  });
});

// ── 문의 사진 ──

const httpError = (status, code) => ({
  response: { status, data: code ? { code, message: '서버 원문' } : {} },
});
const noResponse = () => new Error('Network Error');
const photo = n => ({ blob: new Blob([`p${n}`]), fileName: `photo-${n}.jpg` });

describe('사진 요청', () => {
  beforeEach(() => {
    apiClient.post.mockResolvedValue({ status: 201, data: {} });
    apiClient.get.mockResolvedValue({ data: new Blob(['jpeg']) });
  });

  // Content-Type 을 직접 넣으면 boundary 가 빠져 서버가 multipart 를 읽지 못한다.
  it('업로드는 file 파트 하나를 60초 timeout 으로만 보내고 Content-Type 을 넣지 않는다', async () => {
    await uploadInquiryAttachment(7, new Blob(['x']), 'photo-1.jpg');

    const [url, form, config] = apiClient.post.mock.calls[0];
    expect(url).toBe('/inquiries/me/7/attachments');
    expect(form).toBeInstanceOf(FormData);
    expect([...form.keys()]).toEqual(['file']);
    expect(form.get('file').name).toBe('photo-1.jpg');
    expect(config).toEqual({ timeout: 60000 });
  });

  it('사진 바이트는 blob 으로 60초 timeout 으로 받는다', async () => {
    const blob = new Blob(['jpeg']);
    apiClient.get.mockResolvedValue({ data: blob });

    await expect(fetchInquiryAttachmentBlob(7, 31)).resolves.toBe(blob);
    expect(apiClient.get).toHaveBeenCalledWith(
      '/inquiries/me/7/attachments/31',
      { responseType: 'blob', timeout: 60000 },
    );
  });

  it('응답에 attachments 배열이 있을 때만 사진 API 가 있는 서버로 본다', () => {
    expect(hasAttachmentSupport({ attachments: [] })).toBe(true);
    expect(hasAttachmentSupport({ attachments: [{ attachmentId: 1 }] })).toBe(
      true,
    );
    expect(hasAttachmentSupport({})).toBe(false);
    expect(hasAttachmentSupport({ attachments: null })).toBe(false);
    expect(hasAttachmentSupport(undefined)).toBe(false);
  });

  // 문의를 고칠 때마다 사진까지 다시 받으면 장당 1MB 안팎을 매번 다시 내려받는다.
  it('내 문의 목록을 무효화해도 받은 사진은 다시 받지 않는다', async () => {
    const { result } = renderHook(() => useInquiryAttachmentBlob(7, 31), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['inquiries', 'me'] });
    });

    expect(apiClient.get).toHaveBeenCalledTimes(1);
    queryClient.clear();
  });
});

// 사진 id 는 다시 쓰이지 않는다. 썸네일·전체 화면·수정 화면이 같은 사진을 볼 때마다 다시 받으면 안 되고,
// 없는 사진(404)을 되풀이해 묻거나 잠깐 바쁜 서버(503)를 한 번도 다시 묻지 않아도 안 된다.
describe('useInquiryAttachmentBlob', () => {
  let savedDefaults;

  beforeEach(() => {
    queryClient.clear();
    savedDefaults = queryClient.getDefaultOptions();
    // 재시도 사이의 기본 대기(1초)를 없앤다. 재시도 여부는 훅의 retry 규칙이 정한다.
    queryClient.setDefaultOptions({
      ...savedDefaults,
      queries: { ...savedDefaults.queries, retryDelay: 0 },
    });
  });
  afterEach(() => {
    queryClient.setDefaultOptions(savedDefaults);
    queryClient.clear();
  });

  it.each([
    ['404', httpError(404), 1],
    ['400', httpError(400, 'CLIENT-001'), 1],
    ['503', httpError(503), 2],
    ['응답 없음', noResponse(), 2],
  ])('%s 이면 모두 %i 번 요청한다', async (_, error, expected) => {
    apiClient.get.mockRejectedValue(error);

    const { result } = renderHook(() => useInquiryAttachmentBlob(7, 31), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(apiClient.get).toHaveBeenCalledTimes(expected);
  });

  it('받은 사진은 다시 마운트해도 다시 받지 않는다', async () => {
    apiClient.get.mockResolvedValue({ data: new Blob(['jpeg']) });

    const first = renderHook(() => useInquiryAttachmentBlob(7, 31), {
      wrapper,
    });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    const second = renderHook(() => useInquiryAttachmentBlob(7, 31), {
      wrapper,
    });
    expect(second.result.current.isSuccess).toBe(true);
    await flush();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });
});

describe('isFatalAttachmentError', () => {
  // 코드가 빠진 401·403 도 남은 장이 같은 이유로 실패한다(갱신 실패, 역할 불가).
  it.each([
    ['세션 만료', { sessionExpired: true }],
    ['코드 없는 401', httpError(401)],
    ['코드 없는 403', httpError(403)],
    ['INQUIRY-001', httpError(404, 'INQUIRY-001')],
    ['INQUIRY-003', httpError(400, ' INQUIRY-003 ')],
    ['INQUIRY-008', httpError(400, 'INQUIRY-008')],
    ['AUTH-002', httpError(403, 'AUTH-002')],
  ])('%s 은 치명 오류다', (_, error) => {
    expect(isFatalAttachmentError(error)).toBe(true);
  });

  it.each([
    ['응답 없음', noResponse()],
    ['코드 없는 400', httpError(400)],
    ['CLIENT-001', httpError(400, 'CLIENT-001')],
    ['INQUIRY-012', httpError(400, 'INQUIRY-012')],
    ['INQUIRY-011', httpError(503, 'INQUIRY-011')],
    ['CLIENT-010', httpError(409, 'CLIENT-010')],
  ])('%s 은 그 장만의 실패다', (_, error) => {
    expect(isFatalAttachmentError(error)).toBe(false);
  });
});

describe('useSaveInquiryAttachments', () => {
  let log;

  beforeEach(() => {
    log = [];
    vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    apiClient.post.mockImplementation(async (url, form) => {
      log.push(`post ${form.get('file').name}`);
      return { status: 201, data: {} };
    });
    apiClient.delete.mockImplementation(async url => {
      log.push(`delete ${url.split('/').pop()}`);
      return { data: {} };
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const save = async args => {
    const { result } = renderHook(() => useSaveInquiryAttachments(), {
      wrapper,
    });
    let outcome;
    await act(async () => {
      outcome = await result.current.mutateAsync({ inquiryId: 7, ...args });
    });
    return outcome;
  };

  // 남은 칸이 있으면 올리기를 먼저 한다. 올리기가 실패해도 옛 사진은 그대로다.
  it('남은 칸이 있으면 올리기가 먼저이고 지우기는 나중이다', async () => {
    const outcome = await save({
      existingCount: 1,
      deletes: [11],
      uploads: [photo(1)],
    });

    expect(log).toEqual(['post photo-1.jpg', 'delete 11']);
    expect(outcome).toMatchObject({ uploaded: 1, deleted: 1, keptDeletes: 0 });
  });

  it('3장이 찬 문의에서 바꿔 끼우면 넘치는 만큼만 지우기를 먼저 보낸다', async () => {
    await save({ existingCount: 3, deletes: [11, 12], uploads: [photo(1)] });

    expect(log).toEqual(['delete 11', 'post photo-1.jpg', 'delete 12']);
  });

  it('새 사진이 실패하면 나중 지우기를 보내지 않고 keptDeletes 로 센다', async () => {
    apiClient.post.mockImplementation(async (url, form) => {
      log.push(`post ${form.get('file').name}`);
      throw noResponse();
    });

    const outcome = await save({
      existingCount: 1,
      deletes: [11],
      uploads: [photo(1)],
    });

    expect(log).toEqual(['post photo-1.jpg']);
    expect(outcome.keptDeletes).toBe(1);
    expect(outcome.failedUploads).toHaveLength(1);
    expect(outcome.deleted).toBe(0);
  });

  // 같은 사진이 이미 있으면 서버는 새 행 없이 200 으로 그 사진을 돌려준다(느린 망에서 다시 올린 경우).
  it('200 응답도 성공으로 센다', async () => {
    apiClient.post.mockResolvedValue({ status: 200, data: { data: {} } });

    const outcome = await save({ existingCount: 0, uploads: [photo(1)] });

    expect(outcome).toMatchObject({ uploaded: 1, failedUploads: [] });
  });

  it('앞 장이 끝나기 전에 다음 장을 보내지 않고 보내기 전마다 진행을 알린다', async () => {
    const pending = [];
    apiClient.post.mockImplementation(
      () =>
        new Promise(resolve => {
          pending.push(resolve);
        }),
    );
    const onProgress = vi.fn();
    const { result } = renderHook(() => useSaveInquiryAttachments(), {
      wrapper,
    });

    let saving;
    await act(async () => {
      saving = result.current.mutateAsync({
        inquiryId: 7,
        existingCount: 0,
        uploads: [photo(1), photo(2)],
        onProgress,
      });
    });
    await flush();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenLastCalledWith({ current: 1, total: 2 });

    await act(async () => {
      pending[0]({ status: 201, data: {} });
    });
    await flush();
    expect(apiClient.post).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenLastCalledWith({ current: 2, total: 2 });

    await act(async () => {
      pending[1]({ status: 201, data: {} });
      await saving;
    });
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['응답 없음', noResponse()],
    ['415', httpError(415, 'INQUIRY-006')],
    ['CLIENT-001', httpError(400, 'CLIENT-001')],
    ['INQUIRY-011', httpError(503, 'INQUIRY-011')],
    ['INQUIRY-012', httpError(400, 'INQUIRY-012')],
  ])('%s 인 장은 실패로 세고 다음 장을 보낸다', async (_, error) => {
    apiClient.post
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ status: 201, data: {} });

    const outcome = await save({
      existingCount: 0,
      uploads: [photo(1), photo(2)],
    });

    expect(apiClient.post).toHaveBeenCalledTimes(2);
    expect(outcome.uploaded).toBe(1);
    expect(outcome.failedUploads).toEqual([{ index: 0, error }]);
    expect(outcome.stopped).toBe(false);
  });

  it.each([
    ['INQUIRY-003', httpError(400, 'INQUIRY-003')],
    ['INQUIRY-008', httpError(400, 'INQUIRY-008')],
    ['INQUIRY-001', httpError(404, 'INQUIRY-001')],
    ['AUTH-002', httpError(403, 'AUTH-002')],
    [
      '세션 만료',
      { sessionExpired: true, response: { status: 401, data: {} } },
    ],
  ])('%s 이면 멈추고 남은 장을 실패로 센다', async (_, error) => {
    apiClient.post.mockRejectedValue(error);

    const outcome = await save({
      existingCount: 0,
      uploads: [photo(1), photo(2), photo(3)],
    });

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(outcome.failedUploads.map(item => item.index)).toEqual([0, 1, 2]);
    expect(outcome.stopped).toBe(true);
  });

  // 다른 탭에서 이미 지운 사진이면 목표 상태와 같다. 문의가 사라졌으면 뒤따르는 업로드가 모두 실패한다.
  it('지우기의 INQUIRY-010 은 성공으로 치고 INQUIRY-001 은 멈춘다', async () => {
    apiClient.delete.mockRejectedValueOnce(httpError(404, 'INQUIRY-010'));
    const gone = await save({
      existingCount: 3,
      deletes: [11],
      uploads: [photo(1)],
    });
    expect(gone).toMatchObject({ deleted: 1, uploaded: 1, failedDeletes: [] });

    apiClient.post.mockClear();
    apiClient.delete.mockRejectedValueOnce(httpError(404, 'INQUIRY-001'));
    const missing = await save({
      existingCount: 3,
      deletes: [11],
      uploads: [photo(1)],
    });
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(missing.failedDeletes).toHaveLength(1);
    expect(missing.failedUploads).toHaveLength(1);
    expect(missing.stopped).toBe(true);
  });

  // 먼저 보낼 지우기가 둘인데 첫 지우기에서 멈추면, 보내지 못한 둘째도 '그대로 둔 사진'으로 안내해야 한다.
  it('먼저 지우기가 치명 오류로 멈추면 보내지 못한 먼저 지우기도 keptDeletes 로 센다', async () => {
    apiClient.delete.mockImplementationOnce(async url => {
      log.push(`delete ${url.split('/').pop()}`);
      throw httpError(400, 'INQUIRY-003');
    });

    const outcome = await save({
      existingCount: 3,
      deletes: [11, 12],
      uploads: [photo(1), photo(2)],
    });

    expect(log).toEqual(['delete 11']);
    expect(outcome.failedDeletes.map(item => item.attachmentId)).toEqual([11]);
    expect(outcome.keptDeletes).toBe(1);
    expect(outcome.failedUploads.map(item => item.index)).toEqual([0, 1]);
    expect(outcome.stopped).toBe(true);
  });

  it('부분 실패에도 reject 하지 않고 무효화를 한 번만 한다', async () => {
    apiClient.post
      .mockResolvedValueOnce({ status: 201, data: {} })
      .mockRejectedValueOnce(noResponse());

    const outcome = await save({
      existingCount: 0,
      uploads: [photo(1), photo(2)],
    });

    expect(outcome).toMatchObject({ uploaded: 1, stopped: false });
    expect(outcome.failedUploads).toHaveLength(1);
    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(1);
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['inquiries', 'me'],
    });
  });
});
