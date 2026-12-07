import { vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useObjectUrl } from './useObjectUrl';

// jsdom 에는 createObjectURL 이 없다.
beforeEach(() => {
  let seed = 0;
  URL.createObjectURL = vi.fn(() => {
    seed += 1;
    return `blob:mock-${seed}`;
  });
  URL.revokeObjectURL = vi.fn();
});

describe('useObjectUrl', () => {
  it('blob 이 있으면 URL 을 만들고 없으면 null 이다', () => {
    const blob = new Blob(['a']);
    const { result, rerender } = renderHook(value => useObjectUrl(value), {
      initialProps: blob,
    });

    expect(result.current).toBe('blob:mock-1');
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);

    rerender(null);
    expect(result.current).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1');
  });

  it('blob 이 바뀌면 옛 URL 을 풀고 새 URL 을 만든다', () => {
    const { result, rerender } = renderHook(value => useObjectUrl(value), {
      initialProps: new Blob(['a']),
    });

    rerender(new Blob(['b']));

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1');
    expect(result.current).toBe('blob:mock-2');
  });

  it('언마운트하면 URL 을 푼다', () => {
    const blob = new Blob(['a']);
    const { unmount } = renderHook(() => useObjectUrl(blob));

    unmount();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1');
  });

  it('null 이면 URL 을 만들지 않는다', () => {
    const { result } = renderHook(() => useObjectUrl(null));

    expect(result.current).toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
