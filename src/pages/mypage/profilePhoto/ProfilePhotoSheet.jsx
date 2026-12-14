import React, { useRef } from 'react';
import { createPortal } from 'react-dom';

import Avatar from './Avatar';
import { useDialogBehavior } from './useDialogBehavior';

// 사진이 있을 때 사진을 누르면 여는 시트. 휴대폰에서는 화면 아래에 붙고, 넓은 화면에서는 가운데에 뜬다.
// 사진 제거는 확인 없이 바로 지운다(담당자 결정). 지우는 동안에는 닫히지 않는다.
const ProfilePhotoSheet = ({
  photoUrl,
  removing,
  error,
  onUpload,
  onRemove,
  onClose,
}) => {
  const dialogRef = useRef(null);
  useDialogBehavior(dialogRef, () => {
    if (!removing) onClose();
  });

  return createPortal(
    <div
      className="profile-sheet-scrim"
      onClick={event => {
        if (event.target === event.currentTarget && !removing) onClose();
      }}>
      <div
        ref={dialogRef}
        className="profile-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-sheet-title">
        <Avatar url={photoUrl} className="is-sheet" />
        <h2 id="profile-sheet-title" className="profile-sheet-title">
          프로필 사진
        </h2>
        {error && (
          <p className="profile-sheet-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile-sheet-actions">
          <button
            type="button"
            className="profile-sheet-action is-primary"
            disabled={removing}
            onClick={onUpload}>
            사진 업로드
          </button>
          <button
            type="button"
            className="profile-sheet-action is-danger"
            disabled={removing}
            onClick={onRemove}>
            {removing ? '제거 중' : '사진 제거'}
          </button>
          <button
            type="button"
            className="profile-sheet-action"
            disabled={removing}
            onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default ProfilePhotoSheet;
