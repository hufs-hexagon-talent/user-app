import React from 'react';
import { X } from 'lucide-react';

const retryButtonClass =
  'inline-flex min-h-[44px] items-center rounded-md border border-[#002D56] bg-white px-4 text-sm font-semibold text-[#002D56] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]';
const closeButtonClass =
  '-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-gray-600 hover:bg-orange-100 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002D56]';

// 문의는 접수·수정됐지만 사진 일부가 실패했을 때의 안내(attachmentNotice 의 값). 상세와 목록이 함께 쓴다.
// '수정에서 다시 올리기'는 다시 올릴 수 있는 안내이고 호출자가 onRetry 를 줄 때만 그린다 —
// 답변이 끝난 문의나 목록 화면(문의가 목록에 없는 경우)에서는 주지 않는다.
const AttachmentNoticeBox = ({ notice, onClose, onRetry }) => {
  if (!notice) return null;
  const canRetry = notice.retryable === true && typeof onRetry === 'function';

  return (
    <div
      role="alert"
      className="mb-4 rounded-md border border-orange-200 bg-orange-50 px-3 py-3 text-sm text-gray-800 break-keep">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900">{notice.title}</p>
          {notice.reason && <p className="mt-1">{notice.reason}</p>}
          {notice.deleteLine && <p className="mt-1">{notice.deleteLine}</p>}
          {notice.keptLine && <p className="mt-1">{notice.keptLine}</p>}
        </div>
        <button
          type="button"
          aria-label="사진 안내 닫기"
          onClick={onClose}
          className={closeButtonClass}>
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
      {canRetry && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={onRetry} className={retryButtonClass}>
            수정에서 다시 올리기
          </button>
        </div>
      )}
    </div>
  );
};

export default AttachmentNoticeBox;
