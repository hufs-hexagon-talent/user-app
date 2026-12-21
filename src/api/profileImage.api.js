import { useMutation, useQueryClient } from '@tanstack/react-query';

import { apiClient } from './client';

// 사진은 서버 처리보다 전송이 긴 요청이다. 문의 사진과 같이 앞단 nginx 의 60초에서 끊는다.
export const PROFILE_IMAGE_TIMEOUT_MS = 60000;

// Content-Type 은 직접 넣지 않는다. FormData 면 axios 가 헤더를 비워 브라우저가 boundary 를 붙인다.
export const uploadProfileImage = async blob => {
  const form = new FormData();
  form.append('file', blob, 'profile.jpg');
  const response = await apiClient.put('/users/me/profile-image', form, {
    timeout: PROFILE_IMAGE_TIMEOUT_MS,
  });
  return response.data.data;
};

export const deleteProfileImage = async () => {
  const response = await apiClient.delete('/users/me/profile-image');
  return response.data.data;
};

// 응답의 새 사진 주소를 본인 정보 캐시에 넣는다. /users/me 를 다시 부르지 않아도 마이페이지 사진이 바로 바뀐다.
// 요청을 보낸 계정(onMutate 가 남긴 userId)과 지금 캐시의 계정이 같을 때만 넣는다. 응답이 늦게 오는 사이
// 다른 계정이 로그인하면(같은 탭의 재로그인, 다른 탭의 로그인 뒤 재조회) 앞 사람의 사진이 그 계정 화면에 들어가기 때문이다.
const useApplyToMe = () => {
  const queryClient = useQueryClient();
  return {
    onMutate: () => ({ userId: queryClient.getQueryData(['me'])?.userId }),
    onSuccess: (result, _variables, context) => {
      const me = queryClient.getQueryData(['me']);
      if (!me || context?.userId == null || me.userId !== context.userId) return;
      queryClient.setQueryData(['me'], {
        ...me,
        profileImageUrl: result?.profileImageUrl ?? null,
      });
    },
  };
};

export const useUploadProfileImage = () => {
  const applyToMe = useApplyToMe();
  return useMutation({ mutationFn: uploadProfileImage, ...applyToMe });
};

export const useDeleteProfileImage = () => {
  const applyToMe = useApplyToMe();
  return useMutation({ mutationFn: deleteProfileImage, ...applyToMe });
};
