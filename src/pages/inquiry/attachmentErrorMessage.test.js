import {
  attachmentErrorMessage,
  attachmentNotice,
  countAttachmentFailures,
  rejectReasonMessage,
  stoppedBySessionExpiry,
} from './attachmentErrorMessage';

const httpError = (status, code, message = '서버 원문') => ({
  response: { status, data: code == null ? {} : { code, message } },
});

describe('attachmentErrorMessage', () => {
  it.each([
    ['INQUIRY-001', 404, '문의를 찾을 수 없습니다.'],
    [
      'INQUIRY-003',
      400,
      '답변이 끝난 문의에는 사진을 올리거나 지울 수 없습니다.',
    ],
    ['AUTH-002', 403, '본인 문의에만 사진을 올릴 수 있습니다.'],
    ['INQUIRY-008', 400, '사진은 한 문의에 3장까지 올릴 수 있습니다.'],
    ['INQUIRY-006', 415, 'JPEG, PNG, WebP 사진만 올릴 수 있습니다.'],
    ['CLIENT-007', 415, 'JPEG, PNG, WebP 사진만 올릴 수 있습니다.'],
    [
      'INQUIRY-007',
      415,
      'HEIC 사진은 올릴 수 없습니다. 다른 사진을 골라 주세요.',
    ],
    ['INQUIRY-009', 413, '사진이 너무 큽니다. 다른 사진을 골라 주세요.'],
    ['CLIENT-011', 413, '사진이 너무 큽니다. 다른 사진을 골라 주세요.'],
    [
      'INQUIRY-011',
      503,
      '사진을 처리하는 요청이 많습니다. 잠시 뒤 다시 올려 주세요.',
    ],
    [
      'SYS-002',
      503,
      '사진을 처리하는 요청이 많습니다. 잠시 뒤 다시 올려 주세요.',
    ],
    [
      'INQUIRY-012',
      400,
      '문의 한 건에 올릴 수 있는 사진 용량을 넘었습니다. 올린 사진을 지우거나 다른 사진을 골라 주세요.',
    ],
    [
      'CLIENT-010',
      409,
      '다른 요청과 겹쳐 사진을 올리지 못했습니다. 다시 올려 주세요.',
    ],
  ])('업로드 %s 는 학생용 문구로 바꾼다', (code, status, expected) => {
    expect(attachmentErrorMessage(httpError(status, code))).toBe(expected);
  });

  it('응답이 없거나 모르는 코드면 기본 문구다', () => {
    expect(attachmentErrorMessage(new Error('Network Error'))).toBe(
      '사진을 올리지 못했습니다.',
    );
    expect(attachmentErrorMessage(httpError(400, 'CLIENT-001'))).toBe(
      '사진을 올리지 못했습니다.',
    );
  });

  // 시간당 시도 상한은 두지 않기로 했다(2026-09-30). 첨부 API 는 CLIENT-008 을 내지 않는다.
  it('CLIENT-008 은 첨부 전용 문구가 없어 기본 문구다', () => {
    expect(attachmentErrorMessage(httpError(429, 'CLIENT-008'))).toBe(
      '사진을 올리지 못했습니다.',
    );
  });

  // 코드가 빠진 응답이 와도 상태로 맞는 문구에 떨어진다. INQUIRY-009 는 413 과 같은 문구다.
  it.each([
    [413, '사진이 너무 큽니다. 다른 사진을 골라 주세요.'],
    [415, 'JPEG, PNG, WebP 사진만 올릴 수 있습니다.'],
    [503, '사진을 처리하는 요청이 많습니다. 잠시 뒤 다시 올려 주세요.'],
  ])('코드 없는 %i 는 상태로 가른다', (status, expected) => {
    expect(attachmentErrorMessage(httpError(status))).toBe(expected);
    expect(attachmentErrorMessage(httpError(status, 'UNKNOWN-1'))).toBe(
      expected,
    );
  });

  it('코드 앞뒤 공백을 지우고 서버 원문은 쓰지 않는다', () => {
    expect(attachmentErrorMessage(httpError(400, '  INQUIRY-008 '))).toBe(
      '사진은 한 문의에 3장까지 올릴 수 있습니다.',
    );
    expect(
      attachmentErrorMessage(httpError(400, 'X', '원문 노출')),
    ).not.toMatch(/원문/);
  });

  it('세션 만료는 null 이라 스낵바를 띄우지 않는다', () => {
    expect(
      attachmentErrorMessage({
        sessionExpired: true,
        response: { status: 401, data: {} },
      }),
    ).toBeNull();
  });

  it('지우기는 업로드 문구를 쓰지 않는다', () => {
    expect(attachmentErrorMessage(new Error('x'), 'delete')).toBe(
      '사진을 지우지 못했습니다.',
    );
    expect(attachmentErrorMessage(httpError(503), 'delete')).toBe(
      '사진을 지우지 못했습니다.',
    );
    expect(attachmentErrorMessage(httpError(403, 'AUTH-002'), 'delete')).toBe(
      '본인 문의의 사진만 지울 수 있습니다.',
    );
    expect(
      attachmentErrorMessage(httpError(400, 'INQUIRY-003'), 'delete'),
    ).toBe('답변이 끝난 문의에는 사진을 올리거나 지울 수 없습니다.');
  });
});

describe('rejectReasonMessage', () => {
  it('브라우저에서 줄이지 못한 이유마다 문구가 있다', () => {
    expect(rejectReasonMessage('heic')).toBe(
      'HEIC 사진은 이 브라우저에서 줄일 수 없어 올릴 수 없습니다. 다른 사진을 골라 주세요.',
    );
    expect(rejectReasonMessage('undecodable')).toBe(
      '사진 파일로 읽을 수 없습니다.',
    );
    // 형식은 맞는데 열지 못한 사진을 '너무 커서' 로 단정하지 않는다. 손상 파일도 이 분기다.
    expect(rejectReasonMessage('decode-failed')).toBe(
      '이 기기에서 사진을 줄이지 못했습니다. 크기가 큰 사진이면 다른 사진을 골라 주세요.',
    );
    expect(rejectReasonMessage('encode-failed')).toBe(
      rejectReasonMessage('decode-failed'),
    );
    expect(rejectReasonMessage('too-large')).toBe(
      '사진을 충분히 줄이지 못해 올릴 수 없습니다.',
    );
    expect(rejectReasonMessage('source-too-large')).toBe(
      rejectReasonMessage('too-large'),
    );
  });
});

const failedUpload = (index, error) => ({ index, error });
const result = (over = {}) => ({
  uploaded: 0,
  deleted: 0,
  failedUploads: [],
  failedDeletes: [],
  keptDeletes: 0,
  stopped: false,
  ...over,
});

// history.state 는 구조화 복제다. 함수가 든 axios 오류가 섞이면 이동 자체가 DataCloneError 로 실패한다.
const expectCloneSafe = notice => {
  Object.values(notice).forEach(value => {
    expect(['string', 'number', 'boolean']).toContain(typeof value);
  });
};

describe('attachmentNotice', () => {
  const twoFailed = result({
    uploaded: 1,
    failedUploads: [
      failedUpload(1, httpError(415, 'INQUIRY-006')),
      failedUpload(2, new Error('Network Error')),
    ],
  });

  it.each([
    ['create', '문의는 접수됐지만 사진 2장을 올리지 못했습니다.'],
    ['update', '문의는 수정됐지만 사진 2장을 올리지 못했습니다.'],
    ['photos', '사진 2장을 올리지 못했습니다.'],
  ])('%s 제목과 첫 실패의 이유 한 줄', (mode, title) => {
    const notice = attachmentNotice({ mode, result: twoFailed });

    expect(notice).toEqual({
      mode,
      title,
      reason: 'JPEG, PNG, WebP 사진만 올릴 수 있습니다.',
      retryable: true,
    });
    expectCloneSafe(notice);
  });

  it('지우기 실패와 지우지 않은 사진 줄을 붙인다', () => {
    const notice = attachmentNotice({
      mode: 'update',
      result: result({
        failedUploads: [failedUpload(0, new Error('x'))],
        failedDeletes: [{ attachmentId: 11, error: new Error('y') }],
        keptDeletes: 1,
      }),
    });

    expect(notice.deleteLine).toBe('사진 1장을 지우지 못했습니다.');
    expect(notice.keptLine).toBe('지우려던 사진 1장은 그대로 두었습니다.');
    expectCloneSafe(notice);
  });

  it('지우기만 실패했으면 제목이 지우기를 말한다', () => {
    const notice = attachmentNotice({
      mode: 'photos',
      result: result({
        deleted: 1,
        failedDeletes: [{ attachmentId: 11, error: new Error('y') }],
      }),
    });

    expect(notice.title).toBe('사진 1장을 지우지 못했습니다.');
    expect(notice.reason).toBe('사진을 지우지 못했습니다.');
    expect(notice.deleteLine).toBeUndefined();
  });

  it('사진 기능이 없는 서버면 이유 줄 없이 다시 올리기를 두지 않는다', () => {
    const notice = attachmentNotice({ mode: 'unavailable' });

    expect(notice).toEqual({
      mode: 'unavailable',
      title: '사진 기능을 지금 쓸 수 없어 문의만 접수했습니다.',
      retryable: false,
    });
  });

  it('세션 만료로 멈춘 결과는 이유 줄이 없고 따로 가려낸다', () => {
    const expired = result({
      failedUploads: [
        failedUpload(0, {
          sessionExpired: true,
          response: { status: 401, data: {} },
        }),
      ],
      stopped: true,
    });

    expect(attachmentNotice({ mode: 'create', result: expired }).reason).toBe(
      undefined,
    );
    expect(stoppedBySessionExpiry(expired)).toBe(true);
    expect(stoppedBySessionExpiry(twoFailed)).toBe(false);
  });

  it('실패 수는 올리기와 지우기를 더한다', () => {
    expect(countAttachmentFailures(result())).toBe(0);
    expect(
      countAttachmentFailures(
        result({
          failedUploads: [failedUpload(0, null)],
          failedDeletes: [{ attachmentId: 1, error: null }],
        }),
      ),
    ).toBe(2);
  });
});
