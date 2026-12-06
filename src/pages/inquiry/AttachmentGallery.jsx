import React, { useState } from 'react';

import { useInquiryAttachmentBlob } from '../../api/inquiry.api';

import PhotoViewerDialog from './PhotoViewerDialog';
import { useObjectUrl } from './useObjectUrl';

const tileButtonClass =
  'flex h-24 w-24 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-100 text-xs text-gray-600 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]';
const loadingTileClass =
  'flex h-24 w-24 animate-pulse items-center justify-center rounded-md border border-gray-200 bg-gray-100';

// 사진 GET 의 오류 본문은 Blob 이라 코드를 읽지 않는다. 받지 못하면 다시 받기 하나만 준다.
// 세션 만료는 로그인 화면으로 가므로 글자를 띄우지 않는다.
const GalleryTile = ({ inquiryId, attachment, number, onOpen }) => {
  const {
    data: blob,
    isError,
    error,
    isFetching,
    refetch,
  } = useInquiryAttachmentBlob(inquiryId, attachment.attachmentId);
  const url = useObjectUrl(blob);

  if (url) {
    return (
      <li>
        <button
          type="button"
          aria-label={`첨부 사진 ${number} 크게 보기`}
          onClick={onOpen}
          className={tileButtonClass}>
          <img src={url} alt="" className="h-full w-full object-cover" />
        </button>
      </li>
    );
  }
  if (isError && !isFetching) {
    return (
      <li>
        <button
          type="button"
          aria-label={`첨부 사진 ${number} 다시 불러오기`}
          onClick={() => refetch()}
          className={tileButtonClass}>
          {error?.sessionExpired ? '' : '불러오지 못함'}
        </button>
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        disabled
        aria-label={`첨부 사진 ${number} 불러오는 중`}
        className={loadingTileClass}
      />
    </li>
  );
};

// 상세의 본문 상자 안에 두는 썸네일 목록. 사진도 학생이 낸 것이라 본문과 한 묶음이다.
const AttachmentGallery = ({ inquiryId, attachments }) => {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-gray-600">
        사진 {attachments.length}장
      </p>
      <ul aria-label="첨부 사진" className="mt-2 flex flex-wrap gap-2">
        {attachments.map((attachment, index) => (
          <GalleryTile
            key={attachment.attachmentId}
            inquiryId={inquiryId}
            attachment={attachment}
            number={index + 1}
            onOpen={() => {
              setViewerIndex(index);
              setViewerOpen(true);
            }}
          />
        ))}
      </ul>
      <PhotoViewerDialog
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        inquiryId={inquiryId}
        attachments={attachments}
        index={viewerIndex}
        onIndexChange={setViewerIndex}
      />
    </div>
  );
};

export default AttachmentGallery;
