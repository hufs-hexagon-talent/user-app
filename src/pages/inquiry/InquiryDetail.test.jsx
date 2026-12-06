import { vi } from 'vitest';
const {
  mockOpenSuccessSnackbar,
  mockOpenErrorSnackbar,
  mockNavigate,
  mockList,
} = vi.hoisted(() => {
  const mockOpenSuccessSnackbar = vi.fn();
  const mockOpenErrorSnackbar = vi.fn();
  const mockNavigate = vi.fn();
  const mockList = (data, over = {}) =>
    useMyInquiries.mockReturnValue({
      data,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      ...over,
    });
  return {
    mockOpenSuccessSnackbar,
    mockOpenErrorSnackbar,
    mockNavigate,
    mockList,
  };
});
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  useDeleteInquiry,
  useInquiryAttachmentBlob,
  useMyInquiries,
} from '../../api/inquiry.api';
import InquiryDetail from './InquiryDetail';
import { STALE_MESSAGE } from './inquiryView';
vi.mock('../../api/inquiry.api', () => ({
  useAttendanceProcess: () => ({ isPending: true }),
  useMyInquiries: vi.fn(),
  useDeleteInquiry: vi.fn(),
  useInquiryAttachmentBlob: vi.fn(),
}));
vi.mock('../../components/snackbar/SnackBar', () => ({
  useCustomSnackbars: () => ({
    openSuccessSnackbar: mockOpenSuccessSnackbar,
    openErrorSnackbar: mockOpenErrorSnackbar,
  }),
}));
let mockParamId = '1';
let mockLocation = { pathname: '/inquiry/1', state: null };
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({ id: mockParamId }),
  useLocation: () => mockLocation,
}));
const doDelete = vi.fn();
const OPEN_INQUIRY = {
  inquiryId: 1,
  category: 'FACILITY',
  content: '에어컨이 고장났습니다. 확인 부탁드립니다.',
  status: 'OPEN',
  adminMemo: null,
  reservationId: null,
  reservationSummary: null,
  roomId: 1,
  roomName: '306',
  occurredAt: '2026-09-01T09:30:00',
  createAt: '2026-09-01T10:00:00',
  resolvedAt: null,
};
const RESOLVED_INQUIRY = {
  inquiryId: 2,
  category: 'ATTENDANCE',
  content: '출석이 안 잡혔어요.',
  status: 'RESOLVED',
  adminMemo: '확인 후 출석 처리했습니다.',
  reservationId: 10,
  reservationSummary: '2026-08-30 10:00~11:00 201-A',
  createAt: '2026-08-30T09:00:00',
  resolvedAt: '2026-08-30T11:40:00',
};

// 사진 바이트 조회 상태를 사진 id 별로 정한다. 없으면 받아 둔 Blob 이다.
let blobStates;
const blobRefetch = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mockParamId = '1';
  mockLocation = { pathname: '/inquiry/1', state: null };
  blobStates = {};
  let urlSeed = 0;
  URL.createObjectURL = vi.fn(() => {
    urlSeed += 1;
    return `blob:photo-${urlSeed}`;
  });
  URL.revokeObjectURL = vi.fn();
  // 같은 사진에는 같은 Blob 을 돌려준다. 렌더마다 새 Blob 이면 object URL 을 끝없이 다시 만든다.
  const blobs = {};
  useInquiryAttachmentBlob.mockImplementation((inquiryId, attachmentId) => {
    if (blobStates[attachmentId]) return blobStates[attachmentId];
    blobs[attachmentId] ??= new Blob([`photo-${attachmentId}`]);
    return {
      data: blobs[attachmentId],
      isError: false,
      isFetching: false,
      refetch: blobRefetch,
    };
  });
  doDelete.mockResolvedValue({});
  useDeleteInquiry.mockReturnValue({
    mutateAsync: doDelete,
    isPending: false,
  });
  mockList([OPEN_INQUIRY, RESOLVED_INQUIRY]);
});
const openDeleteModal = () =>
  fireEvent.click(
    screen.getByRole('button', {
      name: '삭제',
    }),
  );
describe('InquiryDetail', () => {
  it('유형을 제목으로, 상태 배지와 접수 일시와 메타 줄을 함께 보여준다', () => {
    render(<InquiryDetail />);
    expect(
      screen.getByRole('heading', {
        name: '시설·키오스크 고장',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('답변 대기')).toBeInTheDocument();
    expect(screen.getByText('2026-09-01 10:00')).toBeInTheDocument();
    expect(screen.getByText('306 · 발생 2026-09-01 09:30')).toBeInTheDocument();
  });

  // 목록은 2줄로 자른다. 전문을 읽을 곳은 여기뿐이라 잘라서는 안 된다.
  it('본문을 자르지 않고 줄바꿈까지 살려서 보여준다', () => {
    const longContent = `첫 줄입니다.\n둘째 줄입니다.\n${'가'.repeat(400)}`;
    mockList([
      {
        ...OPEN_INQUIRY,
        content: longContent,
      },
    ]);
    render(<InquiryDetail />);

    // 기본 문자열 매처는 줄바꿈을 공백으로 정규화하므로 textContent 를 직접 비교한다.
    const body = screen.getByText(
      (_, el) => el.tagName === 'P' && el.textContent === longContent,
    );
    expect(body).toHaveClass('whitespace-pre-wrap');
    expect(body).not.toHaveClass('line-clamp-2');
  });

  // 학생은 답변을 보러 들어온다. 답변이 본문보다 먼저 온다(§3.2 와 같은 순서).
  it('답변 완료는 관리자 답변을 답변 시각과 함께 본문 위에 그린다', () => {
    mockParamId = '2';
    render(<InquiryDetail />);
    expect(
      screen.getByText('관리자 답변 · 2026-08-30 11:40'),
    ).toBeInTheDocument();
    const answer = screen.getByText('확인 후 출석 처리했습니다.');
    const body = screen.getByText(RESOLVED_INQUIRY.content);
    expect(
      answer.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText('문의 내용')).toBeInTheDocument();
    expect(screen.queryByText(/처리 메모/)).toBeNull();
  });

  // 답변과 본문이 같은 크기의 맨 글이면 어디부터 학생이 쓴 글인지 경계가 없다.
  // jsdom 은 CSS 를 평가하지 않아 모양은 클래스로 본다. 답변은 회색 면, 본문은 테두리 상자다.
  it('문의 내용 라벨과 본문을 답변과 다른 테두리 상자에 함께 담는다', () => {
    mockParamId = '2';
    render(<InquiryDetail />);
    const bodyBox = screen.getByText(RESOLVED_INQUIRY.content).parentElement;
    const answerBox = screen.getByText(
      RESOLVED_INQUIRY.adminMemo,
    ).parentElement;
    expect(bodyBox).toContainElement(screen.getByText('문의 내용'));
    expect(bodyBox).toHaveClass('border');
    expect(bodyBox).not.toHaveClass('bg-gray-50');
    expect(bodyBox).not.toContainElement(answerBox);
    expect(answerBox).not.toContainElement(bodyBox);
    expect(answerBox).toHaveClass('bg-gray-50');
    expect(answerBox).not.toHaveClass('border');
  });

  // 메타 줄은 학생이 고른 예약이다. 두 상자 사이에 따로 떠 있으면 답변에 딸린 줄로도 읽힌다.
  it('연결 예약 줄은 답변 상자가 아니라 본문 상자와 한 묶음이다', () => {
    mockParamId = '2';
    render(<InquiryDetail />);
    const meta = screen.getByText(
      `예약 ${RESOLVED_INQUIRY.reservationSummary}`,
    );
    const bodyBox = screen.getByText(RESOLVED_INQUIRY.content).parentElement;
    const answerBox = screen.getByText(
      RESOLVED_INQUIRY.adminMemo,
    ).parentElement;
    expect(meta.parentElement).toContainElement(bodyBox);
    expect(meta.parentElement).not.toContainElement(answerBox);
    expect(bodyBox).not.toContainElement(meta);
    expect(
      meta.compareDocumentPosition(bodyBox) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // 답변이 아직 없어도 본문은 같은 상자에 담긴다.
  it('답변이 없는 문의도 본문을 테두리 상자에 담는다', () => {
    render(<InquiryDetail />);
    const bodyBox = screen.getByText(OPEN_INQUIRY.content).parentElement;
    expect(bodyBox).toContainElement(screen.getByText('문의 내용'));
    expect(bodyBox).toHaveClass('border');
  });

  // 관리자가 재오픈하면 status 는 OPEN 인데 답변은 남는다. 숨기면 학생은 답변을 잃는다.
  it('재오픈된 문의는 이전 답변을 시각 없이 보여주고 수정·삭제도 남긴다', () => {
    mockList([
      {
        ...OPEN_INQUIRY,
        adminMemo: '자리를 다시 확인해 주세요.',
      },
    ]);
    render(<InquiryDetail />);
    expect(screen.getByText('이전 답변')).toBeInTheDocument();
    expect(screen.getByText('자리를 다시 확인해 주세요.')).toBeInTheDocument();
    expect(screen.queryByText(/이전 답변 ·/)).toBeNull();
    expect(
      screen.getByRole('button', {
        name: '수정',
      }),
    ).toBeInTheDocument();
  });
  it('답변 완료 문의에는 수정·삭제가 없다', () => {
    mockParamId = '2';
    render(<InquiryDetail />);
    expect(
      screen.queryByRole('button', {
        name: '수정',
      }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: '삭제',
      }),
    ).toBeNull();
  });
  it('뒤로 가는 링크와 수정 버튼이 각각 목록·수정 화면으로 보낸다', () => {
    render(<InquiryDetail />);
    fireEvent.click(
      screen.getByRole('button', {
        name: '문의 내역',
      }),
    );
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry');
    fireEvent.click(
      screen.getByRole('button', {
        name: '수정',
      }),
    );
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry/1/edit');
  });
  it('삭제 확인 모달에서 취소를 누르면 삭제 요청을 보내지 않는다', () => {
    render(<InquiryDetail />);
    openDeleteModal();
    expect(
      screen.getByText('해당 문의를 삭제하시겠습니까?'),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: '취소',
      }),
    );
    expect(doDelete).not.toHaveBeenCalled();
    expect(
      screen.queryByText('해당 문의를 삭제하시겠습니까?'),
    ).not.toBeInTheDocument();
  });

  // 지워진 문의의 주소가 히스토리에 남으면 뒤로가기가 곧바로 목록으로 되튕겨 아무 일도
  // 일어나지 않은 것처럼 보인다. replace 로 그 항목을 없앤다.
  it('삭제에 성공하면 스낵바를 띄우고 목록으로 replace 이동한다', async () => {
    render(<InquiryDetail />);
    openDeleteModal();
    fireEvent.click(
      screen.getByRole('button', {
        name: '확인',
      }),
    );
    await waitFor(() => expect(doDelete).toHaveBeenCalledWith(1));
    expect(mockOpenSuccessSnackbar).toHaveBeenCalledWith(
      '문의를 삭제했습니다.',
      3000,
    );
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry', {
      replace: true,
    });
  });
  it('확인 버튼을 두 번 눌러도 삭제 요청은 한 번만 보낸다', async () => {
    let resolveDelete;
    doDelete.mockReturnValue(
      new Promise(resolve => {
        resolveDelete = resolve;
      }),
    );
    render(<InquiryDetail />);
    openDeleteModal();
    const confirmButton = screen.getByRole('button', {
      name: '확인',
    });
    await act(async () => {
      confirmButton.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
        }),
      );
      confirmButton.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
        }),
      );
    });
    expect(doDelete).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveDelete({});
    });
  });
  it('삭제 실패는 서버 원문 대신 학생용 문구를 띄우고 화면에 머문다', async () => {
    doDelete.mockRejectedValue({
      response: {
        status: 403,
        data: {
          code: 'AUTH-002',
          message: '서버 원문',
        },
      },
    });
    render(<InquiryDetail />);
    openDeleteModal();
    fireEvent.click(
      screen.getByRole('button', {
        name: '확인',
      }),
    );
    await waitFor(() =>
      expect(mockOpenErrorSnackbar).toHaveBeenCalledWith(
        '본인 문의만 수정하거나 삭제할 수 있습니다.',
        3000,
      ),
    );
    expect(mockNavigate).not.toHaveBeenCalledWith('/inquiry', {
      replace: true,
    });
  });

  // 로딩 중 find 실패를 "없는 문의" 로 읽으면 주 흐름 전원이 목록으로 튕긴다.
  it('목록을 불러오는 중에는 로딩 문구만 보이고 되돌려 보내지 않는다', () => {
    mockList(undefined, {
      isPending: true,
    });
    render(<InquiryDetail />);
    expect(screen.getByText('문의를 불러오는 중입니다.')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
  it('목록에 없는 문의면 목록으로 replace 이동한다', () => {
    mockParamId = '999';
    render(<InquiryDetail />);
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry', {
      replace: true,
    });
  });
  it('주소의 문의 번호가 숫자가 아니면 목록으로 replace 이동한다', () => {
    mockParamId = 'new';
    render(<InquiryDetail />);
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry', {
      replace: true,
    });
  });
  it('목록 없이 실패하면 오류 문구와 다시 시도를 보여준다', () => {
    const refetch = vi.fn();
    mockList(undefined, {
      isError: true,
      refetch,
    });
    render(<InquiryDetail />);
    expect(screen.getByText('문의를 불러오지 못했습니다.')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  // react-query v5 는 재조회가 실패해도 data 를 유지한다. 손에 쥔 답변을 오류 문구로 덮지 않는다.
  it('배너의 다시 시도는 재조회 중에 잠기고 진행 중으로 표시된다', () => {
    mockList([OPEN_INQUIRY], {
      isError: true,
      isFetching: true,
    });
    render(<InquiryDetail />);
    expect(
      screen.getByRole('button', {
        name: '다시 불러오는 중',
      }),
    ).toBeDisabled();
    expect(screen.getByText(OPEN_INQUIRY.content)).toBeInTheDocument();
  });
  it('캐시가 있는 채로 재조회에 실패하면 배너만 얹고 내용을 지킨다', () => {
    const refetch = vi.fn();
    mockList([OPEN_INQUIRY], {
      isError: true,
      refetch,
    });
    render(<InquiryDetail />);
    expect(screen.getByRole('status')).toHaveTextContent(STALE_MESSAGE);
    expect(screen.getByText(OPEN_INQUIRY.content)).toBeInTheDocument();
    expect(screen.queryByText('문의를 불러오지 못했습니다.')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', {
        name: '다시 시도',
      }),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

const PHOTOS = [{ attachmentId: 31 }, { attachmentId: 32 }];
const NOTICE = {
  mode: 'create',
  title: '문의는 접수됐지만 사진 1장을 올리지 못했습니다.',
  reason: '사진을 올리지 못했습니다.',
  retryable: true,
};
const UNAVAILABLE = {
  mode: 'unavailable',
  title: '사진 기능을 지금 쓸 수 없어 문의만 접수했습니다.',
  retryable: false,
};
const withNotice = (notice, id = '1') => {
  mockParamId = id;
  mockLocation = {
    pathname: `/inquiry/${id}`,
    state: { attachmentNotice: notice },
  };
};

describe('InquiryDetail 첨부 사진', () => {
  it('attachments 가 비었거나 필드가 없으면 사진 영역이 없다', () => {
    const { unmount } = render(<InquiryDetail />);
    expect(screen.queryByRole('list', { name: '첨부 사진' })).toBeNull();
    unmount();

    mockList([{ ...OPEN_INQUIRY, attachments: [] }]);
    render(<InquiryDetail />);
    expect(screen.queryByRole('list', { name: '첨부 사진' })).toBeNull();
    expect(screen.queryByText(/사진 \d장/)).toBeNull();
  });

  // 사진도 학생이 낸 것이라 본문 상자 안에 담는다. 답변이 끝난 뒤에도 무엇을 보냈는지 봐야 한다.
  it.each([
    ['답변 대기', OPEN_INQUIRY],
    ['답변 완료', RESOLVED_INQUIRY],
  ])('%s 문의의 사진 2장이 본문 상자 안에 선다', (_, inquiry) => {
    mockParamId = String(inquiry.inquiryId);
    mockList([{ ...inquiry, attachments: PHOTOS }]);
    render(<InquiryDetail />);

    const bodyBox = screen.getByText(inquiry.content).parentElement;
    const list = screen.getByRole('list', { name: '첨부 사진' });
    expect(bodyBox).toContainElement(list);
    expect(within(bodyBox).getByText('사진 2장')).toBeInTheDocument();
    expect(
      within(list).getByRole('button', { name: '첨부 사진 1 크게 보기' }),
    ).toBeInTheDocument();
    expect(
      within(list).getByRole('button', { name: '첨부 사진 2 크게 보기' }),
    ).toBeInTheDocument();
  });

  it('받는 중인 칸은 잠기고, 실패한 칸은 다시 불러오기로 다시 받는다', () => {
    const refetch = vi.fn();
    blobStates = {
      31: { data: undefined, isError: false, isFetching: true, refetch },
      32: { data: undefined, isError: true, isFetching: false, refetch },
    };
    mockList([{ ...OPEN_INQUIRY, attachments: PHOTOS }]);
    render(<InquiryDetail />);

    expect(
      screen.getByRole('button', { name: '첨부 사진 1 불러오는 중' }),
    ).toBeDisabled();
    const failed = screen.getByRole('button', {
      name: '첨부 사진 2 다시 불러오기',
    });
    expect(failed).toHaveTextContent('불러오지 못함');
    fireEvent.click(failed);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('세션 만료로 받지 못한 칸에는 글자를 띄우지 않는다', () => {
    blobStates = {
      31: {
        data: undefined,
        isError: true,
        isFetching: false,
        error: { sessionExpired: true },
        refetch: vi.fn(),
      },
    };
    mockList([{ ...OPEN_INQUIRY, attachments: [{ attachmentId: 31 }] }]);
    render(<InquiryDetail />);

    expect(
      screen.getByRole('button', { name: '첨부 사진 1 다시 불러오기' }),
    ).toHaveTextContent('');
  });

  it('썸네일을 누르면 전체 화면으로 보고 앞뒤로 넘기며 Escape 로 닫으면 썸네일로 돌아온다', async () => {
    const user = userEvent.setup();
    mockList([{ ...OPEN_INQUIRY, attachments: PHOTOS }]);
    render(<InquiryDetail />);
    const thumb = screen.getByRole('button', { name: '첨부 사진 1 크게 보기' });

    await user.click(thumb);

    const dialog = screen.getByRole('dialog', { name: '첨부 사진 1/2' });
    expect(
      within(dialog).getByRole('img', { name: '첨부 사진 1' }),
    ).toHaveAttribute('src', expect.stringMatching(/^blob:/));
    expect(
      within(dialog).getByRole('button', { name: '이전 사진' }),
    ).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: '다음 사진' }));
    expect(
      screen.getByRole('dialog', { name: '첨부 사진 2/2' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: '다음 사진' }),
    ).toBeDisabled();
    // 비활성이 된 버튼에 포커스가 남으면 body 로 빠진다. 반대편 버튼으로 옮겨 키보드가 이어진다.
    expect(
      within(dialog).getByRole('button', { name: '이전 사진' }),
    ).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(
      screen.getByRole('dialog', { name: '첨부 사진 1/2' }),
    ).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(
      screen.getByRole('dialog', { name: '첨부 사진 2/2' }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(thumb).toHaveFocus());
  });

  it('사진 닫기 버튼으로도 닫힌다', async () => {
    const user = userEvent.setup();
    mockList([{ ...OPEN_INQUIRY, attachments: [{ attachmentId: 31 }] }]);
    render(<InquiryDetail />);
    await user.click(
      screen.getByRole('button', { name: '첨부 사진 1 크게 보기' }),
    );
    const dialog = screen.getByRole('dialog', { name: '첨부 사진 1/1' });
    // 한 장이면 넘길 곳이 없다.
    expect(
      within(dialog).queryByRole('button', { name: '다음 사진' }),
    ).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: '사진 닫기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('전체 화면에서 받지 못한 사진은 안내와 다시 시도를 보인다', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mockList([{ ...OPEN_INQUIRY, attachments: PHOTOS }]);
    render(<InquiryDetail />);
    await user.click(
      screen.getByRole('button', { name: '첨부 사진 1 크게 보기' }),
    );
    blobStates = {
      32: { data: undefined, isError: true, isFetching: false, refetch },
    };

    await user.click(screen.getByRole('button', { name: '다음 사진' }));

    const dialog = screen.getByRole('dialog', { name: '첨부 사진 2/2' });
    expect(
      within(dialog).getByText('사진을 불러오지 못했습니다.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '다시 시도' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('화면을 떠나면 만든 object URL 을 모두 푼다', () => {
    mockList([{ ...OPEN_INQUIRY, attachments: PHOTOS }]);
    const { unmount } = render(<InquiryDetail />);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);

    unmount();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-1');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-2');
  });
});

describe('InquiryDetail 사진 안내', () => {
  it('폼이 넘긴 안내를 보여주고 주소의 state 를 지운다', () => {
    withNotice(NOTICE);
    render(<InquiryDetail />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(NOTICE.title);
    expect(alert).toHaveTextContent(NOTICE.reason);
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry/1', {
      replace: true,
      state: null,
    });

    fireEvent.click(
      within(alert).getByRole('button', { name: '수정에서 다시 올리기' }),
    );
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry/1/edit');
  });

  it('닫기를 누르면 안내가 사라진다', () => {
    withNotice(NOTICE);
    render(<InquiryDetail />);

    fireEvent.click(screen.getByRole('button', { name: '사진 안내 닫기' }));

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('사진 기능이 없다는 안내와 답변이 끝난 문의에는 다시 올리기가 없다', () => {
    withNotice(UNAVAILABLE);
    const { unmount } = render(<InquiryDetail />);
    expect(screen.getByRole('alert')).toHaveTextContent(UNAVAILABLE.title);
    expect(
      screen.queryByRole('button', { name: '수정에서 다시 올리기' }),
    ).toBeNull();
    unmount();

    withNotice(NOTICE, '2');
    render(<InquiryDetail />);
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE.title);
    expect(
      screen.queryByRole('button', { name: '수정에서 다시 올리기' }),
    ).toBeNull();
  });

  // 접수는 됐지만 그 뒤 목록 재조회가 실패하면 목록에 새 문의가 없다. 곧바로 되돌리면 안내를 잃는다.
  it('목록에 없는 문의로 안내가 오면 곧바로 되돌리지 않고 한 번 다시 받는다', async () => {
    const refetch = vi
      .fn()
      .mockResolvedValue({ isError: true, data: [OPEN_INQUIRY] });
    withNotice(NOTICE, '55');
    mockList([OPEN_INQUIRY], { refetch });
    render(<InquiryDetail />);

    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
    // 다시 받기가 풀린 뒤의 판단까지 기다린다. 실패한 재조회의 옛 목록에는 이 문의가 없으므로, 실패를
    // 가려내지 못하면 안내를 들고 목록으로 옮겨 간다.
    await act(async () => {});
    expect(mockNavigate).not.toHaveBeenCalledWith(
      '/inquiry',
      expect.anything(),
    );
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('/inquiry/55', {
      replace: true,
      state: null,
    });
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE.title);
    expect(screen.getByText('문의를 불러오지 못했습니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
  });

  it('다시 받은 목록에 문의가 생기면 상세를 그린다', async () => {
    const created = {
      ...OPEN_INQUIRY,
      inquiryId: 55,
      content: '새로 접수한 문의',
      attachments: [],
    };
    const refetch = vi
      .fn()
      .mockResolvedValue({ isError: false, data: [OPEN_INQUIRY, created] });
    withNotice(NOTICE, '55');
    mockList([OPEN_INQUIRY], { refetch });
    const { rerender } = render(<InquiryDetail />);
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));

    mockList([OPEN_INQUIRY, created], { refetch });
    rerender(<InquiryDetail />);

    expect(screen.getByText('새로 접수한 문의')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE.title);
    expect(
      screen.getByRole('button', { name: '수정에서 다시 올리기' }),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalledWith(
      '/inquiry',
      expect.anything(),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('다시 받았는데도 없으면 안내를 목록 화면에 넘긴다', async () => {
    const refetch = vi
      .fn()
      .mockResolvedValue({ isError: false, data: [OPEN_INQUIRY] });
    withNotice(NOTICE, '55');
    mockList([OPEN_INQUIRY], { refetch });
    render(<InquiryDetail />);

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/inquiry', {
        replace: true,
        state: { attachmentNotice: NOTICE },
      }),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
