import { vi } from 'vitest';
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { RecoilRoot } from 'recoil';

import { currentAuthEpoch } from '../api/authEpoch';
import { apiClient } from '../api/client';
import { INQUIRY_DRAFT_KEY } from '../pages/inquiry/inquiryDraft';
import { broadcastAuth, forgetTabAccount } from './authSync';
import useAuth from './useAuth';

vi.mock('../api/client', () => ({
  apiClient: { post: vi.fn() },
}));
vi.mock('./authSync', () => ({
  broadcastAuth: vi.fn(),
  forgetTabAccount: vi.fn(),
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

// 다른 탭이 앞 계정의 화면을 들고 있지 않도록 알린다.
describe('useAuth 다른 탭 알림', () => {
  it('로그인에 성공하면 탭의 계정 기록을 비우고 다른 탭에 알린다', async () => {
    apiClient.post.mockResolvedValue({ data: { data: {}, message: 'ok' } });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login({ id: '202001731', password: 'pw' });
    });

    expect(forgetTabAccount).toHaveBeenCalled();
    expect(broadcastAuth).toHaveBeenCalledWith('login');
  });

  it('로그인에 실패하면 알리지 않는다', async () => {
    apiClient.post.mockRejectedValue({ response: { status: 401, data: {} } });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await expect(
        result.current.login({ id: '202001731', password: 'pw' }),
      ).rejects.toThrow();
    });

    expect(broadcastAuth).not.toHaveBeenCalled();
  });

  it('로그아웃하면 요청이 실패해도 다른 탭에 알린다', async () => {
    apiClient.post.mockRejectedValue(new Error('Network Error'));
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await expect(result.current.logout()).rejects.toThrow();
    });

    expect(broadcastAuth).toHaveBeenCalledWith('logout');
  });
});

// 인터셉터는 요청을 보낸 뒤 이 값이 바뀌었으면 토큰 갱신과 재전송을 하지 않는다.
describe('useAuth 계정 경계', () => {
  it('로그인 요청을 보내기 전에 경계를 넘긴다', async () => {
    const before = currentAuthEpoch();
    let atRequest;
    apiClient.post.mockImplementation(async () => {
      atRequest = currentAuthEpoch();
      return { data: { data: {}, message: 'ok' } };
    });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login({ id: '202001731', password: 'pw' });
    });

    expect(atRequest).toBe(before + 1);
  });

  it('로그아웃 요청을 보내기 전에 경계를 넘긴다', async () => {
    const before = currentAuthEpoch();
    let atRequest;
    apiClient.post.mockImplementation(async () => {
      atRequest = currentAuthEpoch();
      return {};
    });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    expect(atRequest).toBe(before + 1);
  });
});
