// 접수 폼의 입력 초안. 큰 사진을 줄이다 폰 탭이 메모리 부족으로 다시 열리면 useState 뿐인 폼 입력이
// 모두 사라진다. 사진을 줄이기 직전에 남기고, 접수 응답을 받자마자(사진을 올리기 전에) 지운다.
// sessionStorage 라 같은 탭에서만 남고 탭을 닫으면 사라진다. 사진과 고른 예약은 넣지 않는다.
// 시간 단계에 답했는지와 '예약과 관계없음' 을 골랐는지는 넣는다. 빼면 되살린 폼이 그 단계를 다시 묻는다.
// 사생활 보호 창·저장 차단·용량 초과·깨진 값이면 초안 없이 지금처럼 동작한다.
//
// 초안에는 쓴 계정(owner)을 함께 적고, 같은 계정에게만 되살린다. 쿠키는 탭이 함께 쓰므로
// 이 탭이 로그아웃이나 로그인을 거치지 않고도 계정이 바뀔 수 있다. owner 는 authSync 의 accountKey 값이다.
// 계정을 모르면(null) 남기지도 되살리지도 않는다. owner 가 없는 옛 초안도 버린다.
export const INQUIRY_DRAFT_KEY = 'inquiry-draft';
export const DRAFT_MAX_AGE_MS = 30 * 60 * 1000;

const optionalString = value => (typeof value === 'string' ? value : null);

export const saveInquiryDraft = ({
  owner,
  category,
  content,
  roomId,
  occurredAt,
  timeAnswered,
  noReservation,
}) => {
  if (typeof owner !== 'string' || owner === '') return;
  try {
    sessionStorage.setItem(
      INQUIRY_DRAFT_KEY,
      JSON.stringify({
        owner,
        savedAt: Date.now(),
        category: category ?? null,
        content: content ?? '',
        roomId: roomId ?? null,
        occurredAt: occurredAt ?? '',
        timeAnswered: timeAnswered === true,
        noReservation: noReservation === true,
      }),
    );
  } catch {
    // 저장하지 못해도 폼은 그대로 쓴다.
  }
};

export const clearInquiryDraft = () => {
  try {
    sessionStorage.removeItem(INQUIRY_DRAFT_KEY);
  } catch {
    // 지우지 못해도 30분 뒤 읽을 때 버린다.
  }
};

export const loadInquiryDraft = (owner, now = Date.now()) => {
  try {
    const raw = sessionStorage.getItem(INQUIRY_DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    const savedAt = Number(draft?.savedAt);
    if (!Number.isFinite(savedAt) || now - savedAt > DRAFT_MAX_AGE_MS) {
      clearInquiryDraft();
      return null;
    }
    // 다른 계정의 초안은 화면에 올리지 않고 지운다.
    if (typeof owner !== 'string' || owner === '' || draft.owner !== owner) {
      clearInquiryDraft();
      return null;
    }
    return {
      category: optionalString(draft.category),
      content: optionalString(draft.content) ?? '',
      roomId: Number.isInteger(draft.roomId) ? draft.roomId : null,
      occurredAt: optionalString(draft.occurredAt) ?? '',
      timeAnswered: draft.timeAnswered === true,
      noReservation: draft.noReservation === true,
    };
  } catch {
    return null;
  }
};
