import React from 'react';

// 사진이 없거나 사진을 받지 못했을 때 보이는 기본 그림. 회색 원 안에 사람 모양이다.
const DefaultPerson = () => (
  <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
    <rect width="96" height="96" fill="#E8EAEE" />
    <circle cx="48" cy="38" r="17" fill="#A8AEB8" />
    <path d="M14 96 C14 70 30 60 48 60 C66 60 82 70 82 96 Z" fill="#A8AEB8" />
  </svg>
);

// url 은 서버가 준 presigned URL 이다. 받기에 실패하면(만료, 권한) onError 로 알려 기본 그림으로 바꾸게 한다.
const Avatar = ({ url, onError, className = '' }) => (
  <span className={`profile-avatar-image ${className}`}>
    {url ? (
      <img src={url} alt="" onError={onError} draggable={false} />
    ) : (
      <DefaultPerson />
    )}
  </span>
);

export default Avatar;
