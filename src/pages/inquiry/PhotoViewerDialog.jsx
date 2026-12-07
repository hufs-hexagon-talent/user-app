import React, { useEffect, useId, useRef } from 'react';
import { CircularProgress, Dialog, IconButton } from '@mui/material';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

import { useInquiryAttachmentBlob } from '../../api/inquiry.api';

import { useObjectUrl } from './useObjectUrl';

const navButtonSx = {
  width: 48,
  height: 48,
  color: '#fff',
  border: '1px solid rgba(255,255,255,0.4)',
  '&.Mui-disabled': { color: 'rgba(255,255,255,0.3)' },
};

// 같은 queryKey 라서 썸네일이 받은 Blob 을 다시 쓴다. object URL 만 이 컴포넌트가 따로 만든다.
const ViewerImage = ({ inquiryId, attachment, number }) => {
  const {
    data: blob,
    isError,
    isFetching,
    refetch,
  } = useInquiryAttachmentBlob(inquiryId, attachment.attachmentId);
  const url = useObjectUrl(blob);

  if (url) {
    return (
      <img
        src={url}
        alt={`첨부 사진 ${number}`}
        className="absolute inset-0 h-full w-full object-contain"
      />
    );
  }
  if (isError && !isFetching) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-sm">
        <p>사진을 불러오지 못했습니다.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex min-h-[44px] items-center rounded-md border border-white/60 px-4 font-semibold text-white focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          다시 시도
        </button>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <CircularProgress
        aria-label="사진을 불러오는 중"
        sx={{ color: '#fff' }}
      />
    </div>
  );
};

// 첨부 사진 전체 화면 보기. 모든 폭에서 화면을 통째로 쓴다. 확대는 페이지 핀치 줌에 맡긴다
// (viewport 설정이 막지 않는다). Escape 와 닫은 뒤 포커스 복귀는 MUI 기본 동작이다 — flowbite 모달은
// 트리거가 DOM 에 남아 있어도 포커스를 잃은 적이 있다(InquiryForm 주석).
// open 과 index 를 따로 받는다. 닫는 트랜지션 동안 index 가 남아 있어야 빈 판이 스치지 않는다.
const PhotoViewerDialog = ({
  open,
  onClose,
  inquiryId,
  attachments,
  index,
  onIndexChange,
}) => {
  const titleId = useId();
  const count = attachments.length;
  const current = Math.min(Math.max(index, 0), Math.max(count - 1, 0));
  const attachment = attachments[current];
  const hasPrev = current > 0;
  const hasNext = current < count - 1;
  const prevRef = useRef(null);
  const nextRef = useRef(null);

  // 끝에 닿으면 그 방향 버튼이 비활성이 된다. 포커스가 그 버튼에 있으면 body 로 빠져 화살표 키가
  // 대화상자에 닿지 않으므로 반대편 버튼으로 옮긴다. 옮기는 것은 다시 그린 뒤다. 그 전에는 반대편
  // 버튼도 아직 비활성이라(첫 사진에서 '다음' 을 누른 경우의 '이전') focus() 가 무시된다.
  const focusAfterRender = useRef(null);
  useEffect(() => {
    const target = focusAfterRender.current;
    if (!target) return;
    focusAfterRender.current = null;
    target.current?.focus();
  });
  const goTo = next => {
    const active = document.activeElement;
    if (next === 0 && active === prevRef.current) {
      focusAfterRender.current = nextRef;
    }
    if (next === count - 1 && active === nextRef.current) {
      focusAfterRender.current = prevRef;
    }
    onIndexChange(next);
  };

  const handleKeyDown = event => {
    if (event.key === 'ArrowLeft' && hasPrev) {
      event.preventDefault();
      goTo(current - 1);
    } else if (event.key === 'ArrowRight' && hasNext) {
      event.preventDefault();
      goTo(current + 1);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
      slotProps={{
        paper: {
          sx: {
            bgcolor: '#000',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
          },
        },
      }}>
      <div className="flex shrink-0 items-center justify-between gap-3 py-2 pl-4 pr-2">
        <h2 id={titleId} className="text-base font-semibold tabular-nums">
          {`첨부 사진 ${current + 1}/${count}`}
        </h2>
        <IconButton
          aria-label="사진 닫기"
          onClick={onClose}
          sx={{ width: 44, height: 44, color: '#fff' }}>
          <X aria-hidden="true" size={22} />
        </IconButton>
      </div>
      <div className="relative min-h-0 flex-1">
        {attachment && (
          <ViewerImage
            key={attachment.attachmentId}
            inquiryId={inquiryId}
            attachment={attachment}
            number={current + 1}
          />
        )}
      </div>
      {count > 1 && (
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3">
          <IconButton
            aria-label="이전 사진"
            ref={prevRef}
            disabled={!hasPrev}
            onClick={() => goTo(current - 1)}
            sx={navButtonSx}>
            <ChevronLeft aria-hidden="true" size={24} />
          </IconButton>
          <IconButton
            aria-label="다음 사진"
            ref={nextRef}
            disabled={!hasNext}
            onClick={() => goTo(current + 1)}
            sx={navButtonSx}>
            <ChevronRight aria-hidden="true" size={24} />
          </IconButton>
        </div>
      )}
    </Dialog>
  );
};

export default PhotoViewerDialog;
