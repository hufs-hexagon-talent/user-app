import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';

import { useInquiryAttachmentBlob } from '../../api/inquiry.api';

import { rejectReasonMessage } from './attachmentErrorMessage';
import { MAX_ATTACHMENTS, PHOTO_ACCEPT } from './attachmentLimits';
import { compressPhoto } from './imageCompress';
import { useObjectUrl } from './useObjectUrl';

export const PHOTO_PRIVACY_HINT =
  '사진은 줄여서 올리고 위치 정보는 지웁니다. 다른 사람의 얼굴이나 학생증이 찍히지 않게 해 주세요.';
export const SWAP_ORDER_NOTICE =
  '사진이 3장이라 지우기를 먼저 보냅니다. 새 사진을 올리지 못하면 지운 사진은 돌아오지 않습니다.';
export const overflowNotice = count =>
  `사진은 최대 3장까지 올릴 수 있습니다. 앞의 ${count}장만 담았습니다.`;
export const photoCountLabel = used => `사진 ${used}/${MAX_ATTACHMENTS}`;

let photoKeySeed = 0;
const nextPhotoKey = () => {
  photoKeySeed += 1;
  return `new-photo-${photoKeySeed}`;
};

// 미리 보기 오른쪽 위의 원 버튼. 보이는 원은 24px 이고 누르는 면은 44px 이다. 누르는 면이 옆 칸을
// 덮지 않게 원을 누르는 면의 오른쪽에 붙인다(inquiry-form.css 의 .photo-thumb-button).
const ThumbButton = ({ label, onClick, disabled, children }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    className="photo-thumb-button">
    <span className="photo-thumb-dot">{children}</span>
  </button>
);

const NewPhotoThumb = ({ photo, number, onRemove, disabled, readOnly }) => {
  const url = useObjectUrl(photo.status === 'ready' ? photo.blob : null);
  return (
    <li className="photo-thumb">
      <span className="photo-thumb-frame">
        {url ? (
          <img src={url} alt={`새 사진 ${number}`} />
        ) : (
          <span className="photo-thumb-note">줄이는 중</span>
        )}
      </span>
      {!readOnly && (
        <ThumbButton
          label={`새 사진 ${number} 빼기`}
          onClick={onRemove}
          disabled={disabled}>
          <X aria-hidden="true" size={14} strokeWidth={2.5} />
        </ThumbButton>
      )}
    </li>
  );
};

// 수정 화면의 기존 사진. 지우기는 '수정하기'를 누를 때 보내므로 여기서는 표시만 바꾼다.
const ExistingPhotoThumb = ({
  inquiryId,
  attachment,
  number,
  removed,
  restoreBlocked,
  onToggle,
  disabled,
  readOnly,
}) => {
  const {
    data: blob,
    isError,
    isFetching,
  } = useInquiryAttachmentBlob(inquiryId, attachment.attachmentId);
  const url = useObjectUrl(blob);
  return (
    <li className="photo-thumb" data-removed={removed || undefined}>
      <span className="photo-thumb-frame">
        {url ? (
          <img src={url} alt={`기존 사진 ${number}`} />
        ) : (
          <span className="photo-thumb-note">
            {isError && !isFetching ? '불러오지 못함' : ''}
          </span>
        )}
        {removed && <span className="photo-thumb-band">지울 예정</span>}
      </span>
      {!readOnly && (
        <ThumbButton
          label={
            removed
              ? `기존 사진 ${number} 되돌리기`
              : `기존 사진 ${number} 지우기`
          }
          onClick={onToggle}
          disabled={disabled || (removed && restoreBlocked)}>
          {removed ? (
            <RotateCcw aria-hidden="true" size={12} strokeWidth={2.5} />
          ) : (
            <X aria-hidden="true" size={14} strokeWidth={2.5} />
          )}
        </ThumbButton>
      )}
    </li>
  );
};

// 문의 내용 카드 아래쪽의 사진 줄(제어 컴포넌트). 새 사진은 고른 즉시 브라우저에서 줄여 두고, 서버에는
// 문의를 접수·수정한 뒤 폼이 한 장씩 올린다. photos 는 { key, status: 'processing' | 'ready', blob } 배열이다.
// readOnly 는 접수를 마친 뒤의 모양이다. 미리 보기만 남기고 빼기와 더하기 칸을 그리지 않는다.
const PhotoPicker = ({
  photos,
  onPhotosChange,
  existingAttachments = [],
  removedIds = [],
  onToggleRemove,
  inquiryId,
  disabled = false,
  readOnly = false,
  onBeforeProcess,
}) => {
  const inputRef = useRef(null);
  const mountedRef = useRef(true);
  // 줄이는 도중에 뺀 사진은 결과도 거절 문구도 버린다.
  const droppedKeysRef = useRef(new Set());
  const [overflowMessage, setOverflowMessage] = useState(null);
  const [rejectMessages, setRejectMessages] = useState([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const keptExisting = existingAttachments.filter(
    attachment => !removedIds.includes(attachment.attachmentId),
  ).length;
  const used = keptExisting + photos.length;
  const room = Math.max(0, MAX_ATTACHMENTS - used);
  // 한 번에 한 장만 줄인다(폰 탭 메모리). 줄이는 동안은 더 담지 않는다.
  const processing = photos.some(photo => photo.status === 'processing');
  const showSwapNotice =
    removedIds.length > 0 &&
    photos.length > 0 &&
    existingAttachments.length + photos.length > MAX_ATTACHMENTS;

  const handleFiles = async event => {
    const files = Array.from(event.target.files ?? []);
    // 같은 파일을 다시 골라도 change 가 오게 비운다.
    event.target.value = '';
    if (files.length === 0) return;
    const accepted = files.slice(0, room);
    setOverflowMessage(
      files.length > accepted.length ? overflowNotice(accepted.length) : null,
    );
    setRejectMessages([]);
    if (accepted.length === 0) return;

    const entries = accepted.map(() => ({
      key: nextPhotoKey(),
      status: 'processing',
    }));
    onPhotosChange(prev => [...prev, ...entries]);
    onBeforeProcess?.();

    for (const [index, file] of accepted.entries()) {
      const { key } = entries[index];
      if (droppedKeysRef.current.has(key)) continue;
      let result;
      try {
        result = await compressPhoto(file);
      } catch {
        result = { ok: false, reason: 'decode-failed' };
      }
      if (!mountedRef.current) return;
      if (droppedKeysRef.current.has(key)) continue;
      if (result.ok) {
        // 함수형 업데이트라서 처리 중에 뺀 사진은 찾지 못해 결과가 버려진다.
        onPhotosChange(prev =>
          prev.map(photo =>
            photo.key === key
              ? { key, status: 'ready', blob: result.blob }
              : photo,
          ),
        );
      } else {
        onPhotosChange(prev => prev.filter(photo => photo.key !== key));
        const message = rejectReasonMessage(result.reason);
        setRejectMessages(prev =>
          prev.includes(message) ? prev : [...prev, message],
        );
      }
    }
  };

  const removeNew = key => {
    droppedKeysRef.current.add(key);
    onPhotosChange(prev => prev.filter(photo => photo.key !== key));
  };

  const hasThumbs = existingAttachments.length > 0 || photos.length > 0;
  if (readOnly && !hasThumbs) return null;

  return (
    <div role="group" aria-label="사진" className="photos">
      <ul aria-label="담은 사진" className="photo-row">
        {existingAttachments.map((attachment, index) => {
          const removed = removedIds.includes(attachment.attachmentId);
          return (
            <ExistingPhotoThumb
              key={`existing-${attachment.attachmentId}`}
              inquiryId={inquiryId}
              attachment={attachment}
              number={index + 1}
              removed={removed}
              restoreBlocked={used >= MAX_ATTACHMENTS}
              onToggle={() => onToggleRemove?.(attachment.attachmentId)}
              disabled={disabled}
              readOnly={readOnly}
            />
          );
        })}
        {photos.map((photo, index) => (
          <NewPhotoThumb
            key={photo.key}
            photo={photo}
            number={index + 1}
            onRemove={() => removeNew(photo.key)}
            disabled={disabled}
            readOnly={readOnly}
          />
        ))}
        {!readOnly && (
          <li>
            {/* 칸에는 '사진 1/3' 만 보인다. 화면 낭독기에는 무엇을 하는 버튼인지 먼저 읽힌다. */}
            <button
              type="button"
              aria-label={`사진 추가, ${photoCountLabel(used)}`}
              onClick={() => inputRef.current?.click()}
              disabled={disabled || processing || room === 0}
              className="photo-add">
              <span className="photo-add-plus" aria-hidden="true">
                +
              </span>
              <span className="photo-add-count">{photoCountLabel(used)}</span>
            </button>
          </li>
        )}
      </ul>
      {/* capture 를 붙이면 카메라만 뜬다. 보관함·촬영·파일 선택을 모두 열어 둔다. */}
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        aria-label="사진 파일 선택"
        className="hidden"
        onChange={handleFiles}
      />

      {/* 빈 사진 줄에는 더하기 칸만 둔다. 사진을 담으면 무엇이 지워지고 무엇을 조심할지 한 줄로 알린다. */}
      {!readOnly && hasThumbs && (
        <p className="photo-note">{PHOTO_PRIVACY_HINT}</p>
      )}
      {!readOnly && showSwapNotice && (
        <p className="photo-note is-warning">{SWAP_ORDER_NOTICE}</p>
      )}
      {!readOnly && overflowMessage && (
        <p role="status" aria-live="polite" className="photo-note">
          {overflowMessage}
        </p>
      )}
      {!readOnly && rejectMessages.length > 0 && (
        <div role="alert" className="photo-note is-error">
          {rejectMessages.map(message => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
    </div>
  );
};

export default PhotoPicker;
