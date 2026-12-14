import React, { useEffect, useRef, useState } from 'react';

import '@studyroom/design/tokens.css';
import './profilePhoto.css';

import {
  useDeleteProfileImage,
  useUploadProfileImage,
} from '../../../api/profileImage.api';
import Logo from '../../../assets/logo/logoCes.png';
import { MAX_SOURCE_BYTES, PHOTO_ACCEPT } from '../../inquiry/attachmentLimits';

import Avatar from './Avatar';
import {
  profileImageErrorMessage,
  TOO_LARGE_SOURCE_MESSAGE,
} from './profileImageErrorMessage';
import ProfilePhotoEditor from './ProfilePhotoEditor';
import ProfilePhotoSheet from './ProfilePhotoSheet';

// 카메라 배지 안의 그림. 사진을 바꿀 수 있다는 표시이고, 누르는 면은 사진 전체다.
const CameraGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M9 4.5 L7.6 6.5 H5 A2 2 0 0 0 3 8.5 V17.5 A2 2 0 0 0 5 19.5 H19 A2 2 0 0 0 21 17.5 V8.5 A2 2 0 0 0 19 6.5 H16.4 L15 4.5 Z"
      fill="currentColor"
    />
    <circle cx="12" cy="13" r="3.6" fill="var(--sr-color-brand)" />
  </svg>
);

const EditableProfilePhoto = ({ me }) => {
  const inputRef = useRef(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetError, setSheetError] = useState(null);
  const [pickError, setPickError] = useState(null);
  const [editorSource, setEditorSource] = useState(null);
  // 받기에 실패한 사진 주소. 같은 주소는 다시 받지 않고 기본 그림을 보인다. 주소가 바뀌면 다시 받는다.
  const [brokenUrl, setBrokenUrl] = useState(null);
  const upload = useUploadProfileImage();
  const remove = useDeleteProfileImage();

  const url = me?.profileImageUrl ?? null;
  const shownUrl = url && url !== brokenUrl ? url : null;

  useEffect(
    () => () => {
      if (editorSource) URL.revokeObjectURL(editorSource);
    },
    [editorSource],
  );

  // 같은 파일을 다시 골라도 change 가 나도록 값을 비운 뒤 연다. 사용자 조작 안에서 불러야 브라우저가 창을 연다.
  const openPicker = () => {
    setPickError(null);
    if (!inputRef.current) return;
    inputRef.current.value = '';
    inputRef.current.click();
  };

  const onAvatarClick = () => {
    if (url) {
      setSheetError(null);
      setSheetOpen(true);
      return;
    }
    openPicker();
  };

  const onFileChange = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_SOURCE_BYTES) {
      setPickError(TOO_LARGE_SOURCE_MESSAGE);
      return;
    }
    setEditorSource(URL.createObjectURL(file));
  };

  const onSave = async blob => {
    await upload.mutateAsync(blob);
    setEditorSource(null);
  };

  const onRemove = () => {
    setSheetError(null);
    remove.mutate(undefined, {
      onSuccess: () => setSheetOpen(false),
      onError: error => setSheetError(profileImageErrorMessage(error, 'delete')),
    });
  };

  return (
    <div className="profile-photo">
      <button
        type="button"
        className="profile-avatar-button"
        aria-label={url ? '프로필 사진 변경' : '프로필 사진 추가'}
        aria-haspopup={url ? 'dialog' : undefined}
        onClick={onAvatarClick}>
        <Avatar url={shownUrl} onError={() => setBrokenUrl(url)} />
        <span className="profile-avatar-badge" aria-hidden="true">
          <CameraGlyph />
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        data-testid="profile-photo-input"
        onChange={onFileChange}
      />
      {pickError && (
        <p className="profile-photo-error" role="alert">
          {pickError}
        </p>
      )}
      {sheetOpen && (
        <ProfilePhotoSheet
          photoUrl={shownUrl}
          removing={remove.isPending}
          error={sheetError}
          onUpload={() => {
            setSheetOpen(false);
            openPicker();
          }}
          onRemove={onRemove}
          onClose={() => setSheetOpen(false)}
        />
      )}
      {editorSource && (
        <ProfilePhotoEditor
          source={editorSource}
          onCancel={() => setEditorSource(null)}
          onSave={onSave}
        />
      )}
    </div>
  );
};

// 서버가 사진을 바꿀 수 있다고 알려 줄 때만(profileImageEditable) 사진 기능을 연다.
// S3 설정이 없는 서버나 사진 API 가 없는 옛 서버에서는 지금처럼 학부 로고를 둔다.
const ProfilePhoto = ({ me }) =>
  me?.profileImageEditable === true ? (
    <EditableProfilePhoto me={me} />
  ) : (
    <img id="logo" src={Logo} alt="cse logo" />
  );

export default ProfilePhoto;
