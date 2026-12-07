import React, { useEffect, useState } from 'react';
import { ClickAwayListener, Tooltip } from '@mui/material';
import { colors } from '@studyroom/design';
import { Info } from 'lucide-react';

// 제목 옆 설명(디자인 저장소 docs/components.md 의 InfoTip). 설명 문장은 화면에 늘 펼쳐 두지 않고
// 이 버튼 뒤에 둔다.
// - 마우스를 올리거나 키보드 초점을 주면 열리고, 마우스가 떠나거나 초점이 빠지거나 Esc 를 누르면 닫힌다.
// - 손가락이나 마우스로 누르면 바깥을 누르거나 Esc 를 누를 때까지 남는다. 키보드(Enter, Space)로
//   누른 것은 남기지 않는다. 키보드 클릭은 detail 이 0 이라 그것으로 가른다.
// - 휴대폰은 누를 때 mouseenter 를 흉내 내지만 바깥을 눌러도 mouseleave 를 보내지 않는 기기가 있다.
//   그래서 바깥을 누르면 마우스로 연 상태도 함께 끈다.
// - 휴대폰에서는 누르면 열린다. MUI Tooltip 의 손가락 열기는 짧게 누르면 열리지 않으므로 끈다.
// 명세의 "한 번에 하나만 열린다" 는 학생 웹에 InfoTip 이 화면마다 하나뿐이라 아직 조정하지 않는다.
const tooltipSlotProps = {
  tooltip: {
    sx: {
      backgroundColor: colors.surface.inverse,
      color: colors.inverse.text.primary,
      fontSize: 13,
      lineHeight: '18px',
      fontWeight: 400,
      padding: '8px 12px',
      borderRadius: '8px',
      maxWidth: 300,
      wordBreak: 'keep-all',
    },
  },
};

export default function InfoTip({ label = '설명', children }) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hoverOpen || pinned;
  // 눌러서 남긴 설명은 초점이 다른 곳에 있어도 Esc 로 닫혀야 한다.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = event => {
      if (event.key !== 'Escape') return;
      setHoverOpen(false);
      setPinned(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <ClickAwayListener
      onClickAway={() => {
        setHoverOpen(false);
        setPinned(false);
      }}>
      <span className="info-tip">
        <Tooltip
          title={children}
          open={open}
          onClose={() => {}}
          describeChild
          disableHoverListener
          disableFocusListener
          disableTouchListener
          placement="bottom-start"
          slotProps={tooltipSlotProps}>
          <button
            type="button"
            aria-label={label}
            className="info-tip-button"
            onMouseEnter={() => setHoverOpen(true)}
            onMouseLeave={() => setHoverOpen(false)}
            onFocus={() => setHoverOpen(true)}
            onBlur={() => setHoverOpen(false)}
            onClick={event => {
              if (event.detail === 0) {
                setHoverOpen(true);
                return;
              }
              setPinned(true);
            }}>
            <Info size={20} aria-hidden="true" />
          </button>
        </Tooltip>
      </span>
    </ClickAwayListener>
  );
}
