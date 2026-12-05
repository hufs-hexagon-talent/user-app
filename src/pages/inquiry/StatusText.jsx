import React from 'react';
import { Typography } from '@mui/material';
import { colors } from '@studyroom/design';

// 상태 글자의 색 넷. 화면의 상태 값은 명세(StatusText)대로 이렇게 옮긴다.
//   예약 상태: 출석 success, 미출석 danger, 처리됨 neutral
//   회원 역할: 재학생 success, 차단 danger, 만료 neutral
//   확인 필요: warning
export const statusTextColor = {
  success: colors.status.success,
  danger: colors.status.danger,
  warning: colors.status.warning,
  neutral: colors.text.tertiary,
};

// 표의 상태 칸과 서랍의 상태 줄. 상태는 색 글자로만 말하고 면, 선, 점, 알약 모양을 두지 않는다.
// 색 바탕 칩은 알약 배지라서 쓰지 않는다. 누를 수 있는 행은 button 이라 그 안에 둘 수 있게 span 으로 그린다.
export default function StatusText({ tone, children }) {
  return (
    <Typography
      variant="control"
      component="span"
      sx={{ color: statusTextColor[tone] }}>
      {children}
    </Typography>
  );
}
