import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Cropper from 'react-easy-crop';

import { cropToJpeg, loadImage } from './cropImage';
import {
  DEVICE_FAILED_MESSAGE,
  OPEN_FAILED_MESSAGE,
  profileImageErrorMessage,
} from './profileImageErrorMessage';
import { useDialogBehavior } from './useDialogBehavior';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
// 원형 틀과 편집 영역 가장자리 사이의 여백(한쪽). 틀 밖의 사진이 어둡게 보여야 어디를 자르는지 알 수 있다.
const RING_MARGIN = 20;

// 편집 영역 크기에 맞춰 원형 틀의 지름을 정한다. ResizeObserver 가 없는 환경(테스트)에서는 라이브러리 기본값을 쓴다.
const useRingSize = stageRef => {
  const [size, setSize] = useState(undefined);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const edge = Math.floor(Math.min(width, height) - RING_MARGIN * 2);
      setSize(edge > 0 ? { width: edge, height: edge } : undefined);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stageRef]);
  return size;
};

// 사진을 고른 뒤 여는 편집 화면. 휴대폰에서는 화면 전체를 쓰고, 넓은 화면에서는 가운데 모달이다.
// 학생이 원형 틀에 맞춰 사진을 끌고 키우면, "완료"에서 틀 안을 정사각형 JPEG 로 잘라 onSave 에 넘긴다.
// onSave 가 성공하면 부모가 이 화면을 닫는다. 실패하면 화면을 닫지 않고 이유를 적는다.
const ProfilePhotoEditor = ({ source, onCancel, onSave }) => {
  const dialogRef = useRef(null);
  const stageRef = useRef(null);
  const ringSize = useRingSize(stageRef);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [area, setArea] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useDialogBehavior(dialogRef, () => {
    if (!saving) onCancel();
  });

  // 브라우저가 읽지 못하는 파일(HEIC 를 읽지 못하는 브라우저 등)은 편집 영역을 그리지 않고 이유를 적는다.
  useEffect(() => {
    let alive = true;
    loadImage(source)
      .then(() => alive && setLoaded(true))
      .catch(() => {
        if (!alive) return;
        setLoaded(false);
        setError(OPEN_FAILED_MESSAGE);
      });
    return () => {
      alive = false;
    };
  }, [source]);

  const save = async () => {
    if (!area || saving) return;
    setSaving(true);
    setError(null);
    let blob;
    try {
      blob = await cropToJpeg(source, area);
    } catch {
      setError(DEVICE_FAILED_MESSAGE);
      setSaving(false);
      return;
    }
    try {
      await onSave(blob);
    } catch (saveError) {
      setError(profileImageErrorMessage(saveError, 'upload'));
      setSaving(false);
    }
  };

  return createPortal(
    <div className="profile-editor-scrim">
      <div
        ref={dialogRef}
        className="profile-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-editor-title"
        aria-busy={saving}>
        <div className="profile-editor-bar">
          <button
            type="button"
            className="profile-editor-button"
            disabled={saving}
            onClick={onCancel}>
            취소
          </button>
          <h2 id="profile-editor-title" className="profile-editor-title">
            사진 편집
          </h2>
          <button
            type="button"
            className="profile-editor-button is-done"
            disabled={saving || !loaded || !area}
            onClick={save}>
            {saving ? (
              <>
                <span className="profile-spinner" aria-hidden="true" />
                저장 중
              </>
            ) : (
              '완료'
            )}
          </button>
        </div>
        <div
          ref={stageRef}
          className={`profile-editor-stage${saving ? ' is-saving' : ''}`}>
          {loaded && (
            <Cropper
              image={source}
              crop={crop}
              zoom={zoom}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              aspect={1}
              cropShape="round"
              objectFit="cover"
              cropSize={ringSize}
              showGrid={dragging}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
              onInteractionStart={() => setDragging(true)}
              onInteractionEnd={() => setDragging(false)}
            />
          )}
        </div>
        <div className="profile-editor-zoom">
          <span className="profile-zoom-mark is-small" aria-hidden="true" />
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            aria-label="확대"
            disabled={!loaded || saving}
            onChange={event => setZoom(Number(event.target.value))}
          />
          <span className="profile-zoom-mark is-large" aria-hidden="true" />
        </div>
        {error && (
          <p className="profile-editor-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default ProfilePhotoEditor;
