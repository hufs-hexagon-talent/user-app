import { vi } from 'vitest';
import {
  clearInquiryDraft,
  DRAFT_MAX_AGE_MS,
  INQUIRY_DRAFT_KEY,
  loadInquiryDraft,
  saveInquiryDraft,
} from './inquiryDraft';

const OWNER = '41';
const values = {
  category: 'FACILITY',
  content: '키오스크 화면이 꺼졌어요',
  roomId: 2,
  occurredAt: '2026-09-30T10:20',
  timeAnswered: true,
  noReservation: true,
};

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('inquiryDraft', () => {
  it('저장한 값을 그대로 읽는다', () => {
    saveInquiryDraft({ ...values, owner: OWNER });

    expect(loadInquiryDraft(OWNER)).toEqual(values);
  });

  // 다른 단언은 상수를 따라가므로 30분 자체는 여기서 숫자로 고정한다.
  it('초안은 30분 동안만 쓴다', () => {
    expect(DRAFT_MAX_AGE_MS).toBe(1800000);

    saveInquiryDraft({ ...values, owner: OWNER });
    const savedAt = JSON.parse(
      sessionStorage.getItem(INQUIRY_DRAFT_KEY),
    ).savedAt;
    expect(loadInquiryDraft(OWNER, savedAt + 1800000)).toEqual(values);
    expect(loadInquiryDraft(OWNER, savedAt + 1800001)).toBeNull();
  });

  it('30분이 지난 초안은 null 이고 지워진다', () => {
    saveInquiryDraft({ ...values, owner: OWNER });
    const later = Date.now() + DRAFT_MAX_AGE_MS + 1000;

    expect(loadInquiryDraft(OWNER, later)).toBeNull();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
  });

  // 이전 버전이 남긴 초안에는 두 값이 없다. 답하지 않은 것으로 읽는다.
  it('시간 답과 예약 없음 선택이 없는 초안은 false 로 읽는다', () => {
    sessionStorage.setItem(
      INQUIRY_DRAFT_KEY,
      JSON.stringify({
        owner: OWNER,
        savedAt: Date.now(),
        category: 'ETC',
        content: '글',
      }),
    );

    expect(loadInquiryDraft(OWNER)).toEqual({
      category: 'ETC',
      content: '글',
      roomId: null,
      occurredAt: '',
      timeAnswered: false,
      noReservation: false,
    });
  });

  it('깨진 JSON 은 null 이다', () => {
    sessionStorage.setItem(INQUIRY_DRAFT_KEY, '{not json');

    expect(loadInquiryDraft(OWNER)).toBeNull();
  });

  // 쿠키는 탭이 함께 쓴다. 이 탭이 로그아웃을 거치지 않고도 다음 사람의 탭이 될 수 있다.
  it('다른 계정이 남긴 초안은 null 이고 지워진다', () => {
    saveInquiryDraft({ ...values, owner: OWNER });

    expect(loadInquiryDraft('42')).toBeNull();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
  });

  it('계정을 모르면 초안을 읽지 않고 지운다', () => {
    saveInquiryDraft({ ...values, owner: OWNER });

    expect(loadInquiryDraft(null)).toBeNull();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
  });

  // 이전 버전이 남긴 초안에는 owner 가 없다. 누구 것인지 모르므로 버린다.
  it('계정이 적히지 않은 초안은 null 이고 지워진다', () => {
    sessionStorage.setItem(
      INQUIRY_DRAFT_KEY,
      JSON.stringify({ savedAt: Date.now(), category: 'ETC', content: '글' }),
    );

    expect(loadInquiryDraft(OWNER)).toBeNull();
    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
  });

  it('계정을 모르면 초안을 남기지 않는다', () => {
    saveInquiryDraft({ ...values, owner: null });
    saveInquiryDraft(values);

    expect(sessionStorage.getItem(INQUIRY_DRAFT_KEY)).toBeNull();
  });

  it('지우면 다시 읽을 수 없다', () => {
    saveInquiryDraft({ ...values, owner: OWNER });
    clearInquiryDraft();

    expect(loadInquiryDraft(OWNER)).toBeNull();
  });

  // 사생활 보호 창·저장 차단·용량 초과에서 폼이 멈추면 접수 자체를 못 한다.
  it('저장소가 던져도 예외가 밖으로 나가지 않는다', () => {
    // Vitest 의 jsdom 저장소는 Storage.prototype 을 바꿔도 따라가지 않아 전역을 통째로 바꾼다.
    vi.stubGlobal('sessionStorage', {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      getItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    });

    expect(() => saveInquiryDraft({ ...values, owner: OWNER })).not.toThrow();
    expect(loadInquiryDraft(OWNER)).toBeNull();
    expect(() => clearInquiryDraft()).not.toThrow();
  });
});
