import { useEffect, useState } from 'react';

// Blob 을 <img> 에 쓸 object URL 로 바꾼다. 만들고 푸는 일을 한 effect 안에 두어 StrictMode 의
// 이중 실행에도 풀리지 않은 URL 이 남지 않는다. URL 은 캐시에 넣지 않고 컴포넌트마다 따로 만든다.
export const useObjectUrl = blob => {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);

  return blob ? url : null;
};
