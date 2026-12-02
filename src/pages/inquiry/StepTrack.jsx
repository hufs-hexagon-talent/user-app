import React from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { colors, component, space } from '@studyroom/design';

import StatusText, { statusTextColor } from './StatusText';

// 출석 과정 네 단계(예약 → QR 발급 → QR 인식 → 출석 처리). 2026-11-14 v26 견본에서 담당자가 이용 기록 화면의
// 고정 단계로 정했다(docs/rules.md 의 '단계 표시는 요청할 때만' 에 따른 요청이다). 단계마다 이름, 일시, 결과를
// 가운데에 맞춘다. 근거 기록이 있는 단계만 버튼이고, 누르면 화면이 그 기록으로 옮겨 간다.
// 화면이 720 미만이면 세로로 쌓는다. 경계 720 은 견본에서 정한 값이라 값 객체에 키가 없어 여기 둔다.
const STACK_BELOW = '@media (max-width: 719.95px)';
const DOT = '10px';
const LINE = '1px';

const stepBody = (step, hasEvidence) => (
  <>
    <Box
      component="span"
      className="step-node"
      aria-hidden="true"
      sx={{
        width: DOT,
        height: DOT,
        borderRadius: '50%',
        boxSizing: 'border-box',
        border: `2px solid ${hasEvidence ? statusTextColor[step.tone] : colors.border.strong}`,
        bgcolor: hasEvidence ? statusTextColor[step.tone] : colors.surface.card,
        position: 'relative',
        zIndex: 1,
      }}
    />
    <Typography
      className="step-title"
      variant="control"
      component="span"
      style={
        step.colorTitle ? { color: statusTextColor[step.tone] } : undefined
      }
      sx={{ color: colors.text.primary }}>
      {step.title}
    </Typography>
    {(step.result || step.reason) && (
      <span className="step-outcome">
        <StatusText tone={step.tone}>{step.result}</StatusText>
        {step.reason}
      </span>
    )}
    <Typography className="step-time" variant="meta" component="span">
      {step.at}
    </Typography>
  </>
);

const STEP = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  gap: space.controlGap,
  width: '100%',
  py: space.controlGap,
  position: 'relative',
};

export default function StepTrack({ steps, 'aria-label': ariaLabel }) {
  return (
    <Box
      component="ol"
      className="attendance-track"
      aria-label={ariaLabel}
      sx={{
        listStyle: 'none',
        m: 0,
        p: 0,
        display: 'grid',
        gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
        [STACK_BELOW]: { gridTemplateColumns: 'minmax(0, 1fr)' },
      }}>
      {steps.map((step, index) => {
        const hasEvidence = Boolean(step.onSelect);
        return (
          <Box
            component="li"
            className="attendance-step"
            key={step.title}
            sx={{
              position: 'relative',
              // 점 사이를 잇는 선. 첫 단계 앞과 끝 단계 뒤에는 긋지 않는다. 세로 배치에서는 긋지 않는다.
              '&::before':
                index === 0
                  ? undefined
                  : {
                      content: '""',
                      position: 'absolute',
                      top: `calc(${space.controlGap} + ${DOT} / 2)`,
                      left: 0,
                      width: '50%',
                      height: LINE,
                      bgcolor: colors.border.default,
                    },
              '&::after':
                index === steps.length - 1
                  ? undefined
                  : {
                      content: '""',
                      position: 'absolute',
                      top: `calc(${space.controlGap} + ${DOT} / 2)`,
                      right: 0,
                      width: '50%',
                      height: LINE,
                      bgcolor: colors.border.default,
                    },
              [STACK_BELOW]: {
                '&::before': { display: 'none' },
                '&::after': { display: 'none' },
                borderTop:
                  index === 0 ? 'none' : `1px solid ${colors.border.subtle}`,
              },
            }}>
            {hasEvidence ? (
              <ButtonBase
                id={step.id}
                aria-pressed={step.pressed ?? false}
                aria-label={`${step.title} 해당 기록 보기`}
                onClick={() => step.onSelect?.()}
                sx={{
                  ...STEP,
                  borderRadius: component.focusRing.offset,
                  bgcolor: step.pressed
                    ? colors.surface.selected
                    : 'transparent',
                  '@media (hover: hover)': {
                    '&:hover': { bgcolor: colors.surface.hover },
                  },
                  '&.Mui-focusVisible': {
                    outlineOffset: `calc(-1 * ${component.focusRing.width})`,
                  },
                }}>
                {stepBody(step, true)}
              </ButtonBase>
            ) : (
              <Box sx={STEP}>{stepBody(step, step.recorded ?? false)}</Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}
