import { vi } from 'vitest';
import React, { useState } from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

import { useInquiryAttachmentBlob } from '../../api/inquiry.api';

import { compressPhoto } from './imageCompress';
import PhotoPicker, {
  overflowNotice,
  PHOTO_PRIVACY_HINT,
  SWAP_ORDER_NOTICE,
} from './PhotoPicker';

vi.mock('../../api/inquiry.api', () => ({
  useInquiryAttachmentBlob: vi.fn(),
}));
// jsdom 에는 이미지 디코딩과 canvas 가 없다. 줄이기는 imageCompress.test.js 가 본다.
vi.mock('./imageCompress', () => ({
  compressPhoto: vi.fn(),
}));

const file = name => new File([new Uint8Array([0xff, 0xd8, 0xff])], name);
const EXISTING = [{ attachmentId: 31 }, { attachmentId: 32 }];
const FULL = [...EXISTING, { attachmentId: 33 }];

const Harness = ({ existing = [], onBeforeProcess }) => {
  const [photos, setPhotos] = useState([]);
  const [removed, setRemoved] = useState([]);
  return (
    <PhotoPicker
      photos={photos}
      onPhotosChange={setPhotos}
      existingAttachments={existing}
      removedIds={removed}
      onToggleRemove={id =>
        setRemoved(prev =>
          prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id],
        )
      }
      inquiryId={7}
      onBeforeProcess={onBeforeProcess}
    />
  );
};

const input = () => screen.getByLabelText('사진 파일 선택');
const pick = async (...names) => {
  await act(async () => {
    fireEvent.change(input(), { target: { files: names.map(file) } });
  });
};
// 더하기 칸에는 '사진 1/3' 만 보이고 접근 이름은 '사진 추가, 사진 1/3' 이다.
const addButton = () => screen.getByRole('button', { name: /^사진 추가/ });

let urlSeed;
beforeEach(() => {
  urlSeed = 0;
  URL.createObjectURL = vi.fn(() => {
    urlSeed += 1;
    return `blob:photo-${urlSeed}`;
  });
  URL.revokeObjectURL = vi.fn();
  compressPhoto.mockImplementation(async () => ({
    ok: true,
    blob: new Blob(['jpeg']),
    width: 2048,
    height: 1536,
  }));
  useInquiryAttachmentBlob.mockReturnValue({
    data: new Blob(['old']),
    isError: false,
    isFetching: false,
  });
});

describe('PhotoPicker', () => {
  // accept 가 형식을 좁혀야 iOS·macOS Safari 가 HEIC 를 JPEG 로 바꿔 준다. capture 는 카메라만 띄운다.
  it('파일 입력은 JPEG·PNG·WebP 를 여러 장 받고 capture 가 없다', () => {
    render(<Harness />);

    expect(input()).toHaveAttribute(
      'accept',
      'image/jpeg,image/png,image/webp',
    );
    expect(input()).toHaveAttribute('multiple');
    expect(input()).not.toHaveAttribute('capture');
  });

  // 빈 사진 줄에는 더하기 칸만 둔다. 안내 문장은 사진을 담은 뒤에 보인다.
  it('빈 사진 줄은 사진 0/3 더하기 칸만 있고, 사진을 담으면 안내 문장이 보인다', async () => {
    render(<Harness />);

    expect(addButton()).toHaveAccessibleName('사진 추가, 사진 0/3');
    expect(screen.getByText('사진 0/3')).toBeInTheDocument();
    expect(screen.queryByText(PHOTO_PRIVACY_HINT)).toBeNull();

    await pick('a.jpg');

    expect(addButton()).toHaveAccessibleName('사진 추가, 사진 1/3');
    expect(screen.getByText(PHOTO_PRIVACY_HINT)).toBeInTheDocument();
  });

  it('4장을 고르면 앞의 3장만 담고 안내하며, 3장이 차면 사진 추가가 잠긴다', async () => {
    render(<Harness />);

    await pick('a.jpg', 'b.jpg', 'c.jpg', 'd.jpg');

    expect(compressPhoto).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('status')).toHaveTextContent(overflowNotice(3));
    await waitFor(() =>
      expect(screen.getAllByRole('img', { name: /새 사진/ })).toHaveLength(3),
    );
    expect(
      screen.getByRole('button', { name: '새 사진 3 빼기' }),
    ).toBeInTheDocument();
    expect(screen.getByText('사진 3/3')).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
  });

  it('줄이는 동안에는 줄이는 중을 보이고 사진 추가를 잠근다', async () => {
    let finish;
    compressPhoto.mockReturnValue(
      new Promise(resolve => {
        finish = resolve;
      }),
    );
    render(<Harness />);

    await pick('a.jpg');

    expect(screen.getByText('줄이는 중')).toBeInTheDocument();
    expect(addButton()).toBeDisabled();

    await act(async () => {
      finish({ ok: true, blob: new Blob(['x']), width: 10, height: 10 });
    });
    expect(screen.queryByText('줄이는 중')).toBeNull();
    expect(screen.getByRole('img', { name: '새 사진 1' })).toHaveAttribute(
      'src',
      'blob:photo-1',
    );
    expect(addButton()).toBeEnabled();
  });

  it('줄이지 못한 사진은 빼고 이유를 alert 로 알린다', async () => {
    compressPhoto
      .mockResolvedValueOnce({ ok: false, reason: 'heic' })
      .mockResolvedValueOnce({ ok: true, blob: new Blob(['x']) });
    render(<Harness />);

    await pick('a.heic', 'b.jpg');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'HEIC 사진은 이 브라우저에서 줄일 수 없어 올릴 수 없습니다.',
    );
    expect(screen.getAllByRole('img', { name: /새 사진/ })).toHaveLength(1);
    expect(screen.getByText('사진 1/3')).toBeInTheDocument();
  });

  it('새 사진을 빼면 미리 보기 URL 을 푼다', async () => {
    render(<Harness />);
    await pick('a.jpg');

    fireEvent.click(screen.getByRole('button', { name: '새 사진 1 빼기' }));

    expect(screen.queryByRole('img', { name: '새 사진 1' })).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-1');
    expect(screen.getByText('사진 0/3')).toBeInTheDocument();
  });

  it('줄이는 도중에 뺀 사진은 결과가 와도 다시 담지 않는다', async () => {
    let finish;
    compressPhoto.mockReturnValue(
      new Promise(resolve => {
        finish = resolve;
      }),
    );
    render(<Harness />);
    await pick('a.jpg');

    fireEvent.click(screen.getByRole('button', { name: '새 사진 1 빼기' }));
    await act(async () => {
      finish({ ok: false, reason: 'too-large' });
    });

    expect(screen.queryByText('줄이는 중')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('사진 0/3')).toBeInTheDocument();
  });

  // 지우기는 '수정하기' 때 보낸다. 여기서는 표시만 바꾸고 되돌릴 수 있다.
  it('기존 사진을 지울 예정으로 두면 칸이 비고, 되돌리면 다시 찬다', () => {
    render(<Harness existing={EXISTING} />);
    expect(screen.getByText('사진 2/3')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '기존 사진 1' })).toHaveAttribute(
      'src',
      'blob:photo-1',
    );

    fireEvent.click(screen.getByRole('button', { name: '기존 사진 1 지우기' }));

    expect(screen.getByText('지울 예정')).toBeInTheDocument();
    expect(screen.getByText('사진 1/3')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: '기존 사진 1 되돌리기' }),
    );
    expect(screen.queryByText('지울 예정')).toBeNull();
    expect(screen.getByText('사진 2/3')).toBeInTheDocument();
  });

  it('지울 예정인 사진 자리를 새 사진이 채우면 되돌리기가 잠긴다', async () => {
    render(<Harness existing={EXISTING} />);
    fireEvent.click(screen.getByRole('button', { name: '기존 사진 1 지우기' }));

    await pick('a.jpg', 'b.jpg');

    expect(screen.getByText('사진 3/3')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '기존 사진 1 되돌리기' }),
    ).toBeDisabled();
    expect(addButton()).toBeDisabled();
  });

  it('불러오지 못한 기존 사진은 칸에 그렇게 적고 지우기는 그대로 된다', () => {
    useInquiryAttachmentBlob.mockReturnValue({
      data: undefined,
      isError: true,
      isFetching: false,
    });
    render(<Harness existing={[{ attachmentId: 31 }]} />);

    expect(screen.getByText('불러오지 못함')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '기존 사진 1 지우기' }),
    ).toBeEnabled();
  });

  // 탭이 다시 열려도 적던 내용이 돌아오게 폼이 여기서 초안을 남긴다.
  it('onBeforeProcess 는 줄이기 전에 한 번 불린다', async () => {
    const order = [];
    const onBeforeProcess = vi.fn(() => order.push('draft'));
    compressPhoto.mockImplementation(async () => {
      order.push('compress');
      return { ok: true, blob: new Blob(['x']) };
    });
    render(<Harness onBeforeProcess={onBeforeProcess} />);

    await pick('a.jpg', 'b.jpg');

    expect(order).toEqual(['draft', 'compress', 'compress']);
  });

  it('3장이 찬 문의에서 바꿔 끼울 때만 지우기를 먼저 보낸다고 알린다', async () => {
    const { unmount } = render(<Harness existing={FULL} />);
    fireEvent.click(screen.getByRole('button', { name: '기존 사진 3 지우기' }));
    expect(screen.queryByText(SWAP_ORDER_NOTICE)).toBeNull();
    await pick('a.jpg');
    expect(screen.getByText(SWAP_ORDER_NOTICE)).toBeInTheDocument();
    unmount();

    render(<Harness existing={EXISTING} />);
    fireEvent.click(screen.getByRole('button', { name: '기존 사진 1 지우기' }));
    await pick('a.jpg');
    expect(screen.queryByText(SWAP_ORDER_NOTICE)).toBeNull();
  });

  it('담은 사진 목록에 기존 사진, 새 사진, 더하기 칸 순서로 선다', async () => {
    render(<Harness existing={[{ attachmentId: 31 }]} />);
    await pick('a.jpg');

    const items = within(
      screen.getByRole('list', { name: '담은 사진' }),
    ).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByRole('img')).toHaveAccessibleName(
      '기존 사진 1',
    );
    expect(within(items[1]).getByRole('img')).toHaveAccessibleName('새 사진 1');
    expect(within(items[2]).getByRole('button')).toBe(addButton());
  });

  // 접수를 마친 화면은 무엇을 보냈는지만 보인다. 빼기와 더하기가 남으면 아직 고칠 수 있는 것으로 읽힌다.
  it('readOnly 면 미리 보기만 남기고 빼기와 더하기 칸을 그리지 않는다', async () => {
    const { rerender } = render(
      <PhotoPicker
        photos={[{ key: 'p1', status: 'ready', blob: new Blob(['x']) }]}
        onPhotosChange={() => {}}
      />,
    );
    expect(addButton()).toBeInTheDocument();

    rerender(
      <PhotoPicker
        photos={[{ key: 'p1', status: 'ready', blob: new Blob(['x']) }]}
        onPhotosChange={() => {}}
        readOnly
      />,
    );

    expect(screen.getByRole('img', { name: '새 사진 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(PHOTO_PRIVACY_HINT)).toBeNull();
  });

  it('readOnly 이고 사진이 없으면 아무것도 그리지 않는다', () => {
    const { container } = render(
      <PhotoPicker photos={[]} onPhotosChange={() => {}} readOnly />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
