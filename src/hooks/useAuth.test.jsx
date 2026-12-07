import { vi } from 'vitest';
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { RecoilRoot } from 'recoil';

import { apiClient } from '../api/client';
import { INQUIRY_DRAFT_KEY } from '../pages/inquiry/inquiryDraft';
import useAuth from './useAuth';

vi.mock('../api/client', () => ({
  apiClient: { post: vi.fn() },
}));

const wrapper = ({ children }) => <RecoilRoot>{children}</RecoilRoot>;
const writeDraft = () =>
  sessionStorage.setItem(
    INQUIRY_DRAFT_KEY,
    JSON.stringify({
      savedAt: Date.now(),
      category: 'ETC',
      content: '앞 사람',
    }),
  );

beforeEach(() => {
  sessionStorage.clear();
});

// 공용 PC 의 같은 탭에서 다음 계정이 앞 사람의 문의 초안을 보면 안 된다.
describe('useAuth 문의 초안 정리', () => {
  it('로그인에 성공하면 초안을 지운다', async () => {
    apiClient.post.mockResolvedValue({ data: { data: {}, message: 'ok' } });
    writeDraft();
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login({ id: '202001731', password: 'pw' });
    });

    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('로그인에 실패하면 초안을 그대로 둔다', async () => {
    apiClient.post.mockRejectedValue({ response: { status: 401, data: {} } });
    writeDraft();
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await expect(
        result.current.login({ id: '202001731', password: 'pw' }),
      ).rejects.toThrow();
    });

    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).not.toBeNull();
  });

  it('로그아웃하면 요청이 실패해도 초안을 지운다', async () => {
    apiClient.post.mockRejectedValue(new Error('Network Error'));
    writeDraft();
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await expect(result.current.logout()).rejects.toThrow();
    });

    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });
});
