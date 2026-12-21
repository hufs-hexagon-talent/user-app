import { vi } from 'vitest';
import React, { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';
import { cropToJpeg, loadImage } from './cropImage';
import ProfilePhoto from './ProfilePhoto';

vi.mock('../../../api/client', () => ({
  apiClient: { put: vi.fn(), delete: vi.fn() },
}));

// 자르기 계산은 라이브러리 몫이다. 화면이 받은 영역을 cropToJpeg 에 넘기는지만 본다.
vi.mock('react-easy-crop', () => ({
  // 실제 라이브러리처럼 처음 그릴 때 한 번만 영역을 알린다. 화면은 렌더마다 새 콜백을 넘긴다.
  default: ({ onCropComplete }) => {
    useEffect(() => {
      onCropComplete({}, { x: 10, y: 20, width: 300, height: 300 });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-testid="cropper" />;
  },
}));

vi.mock('./cropImage', () => ({
  cropToJpeg: vi.fn(),
  loadImage: vi.fn(),
}));

const PHOTO_URL = 'https://bucket.s3.example/profile-images/a.jpg?X-Amz-Signature=1';
const NEW_URL = 'https://bucket.s3.example/profile-images/b.jpg?X-Amz-Signature=2';

const renderPhoto = me => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  client.setQueryData(['me'], me);
  const view = render(
    <QueryClientProvider client={client}>
      <ProfilePhoto me={me} />
    </QueryClientProvider>,
  );
  return { client, ...view };
};

const pickFile = (file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })) =>
  fireEvent.change(screen.getByTestId('profile-photo-input'), {
    target: { files: [file] },
  });

let clickSpy;
beforeEach(() => {
  vi.clearAllMocks();
  clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => 'blob:local-photo');
  URL.revokeObjectURL = vi.fn();
  loadImage.mockResolvedValue({});
  cropToJpeg.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
});
afterEach(() => {
  clickSpy.mockRestore();
});

describe('ProfilePhoto', () => {
  it('서버가 사진 기능을 알리지 않으면 지금처럼 학부 로고만 보이고 누를 곳이 없다', () => {
    renderPhoto({ name: '홍길동' });
    expect(screen.getByAltText('cse logo')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('사진이 없으면 기본 그림을 보이고, 누르면 사진 고르기 창을 바로 연다', () => {
    renderPhoto({ profileImageEditable: true, profileImageUrl: null });
    fireEvent.click(screen.getByRole('button', { name: '프로필 사진 추가' }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('고른 사진을 편집 화면에서 자르고 완료를 누르면 올린 뒤 화면을 닫고 새 주소를 캐시에 넣는다', async () => {
    apiClient.put.mockResolvedValue({ data: { data: { profileImageUrl: NEW_URL } } });
    const { client } = renderPhoto({ userId: 41, profileImageEditable: true, profileImageUrl: null });
    pickFile();

    const editor = await screen.findByRole('dialog', { name: '사진 편집' });
    const done = within(editor).getByRole('button', { name: '완료' });
    await waitFor(() => expect(done).toBeEnabled());
    fireEvent.click(done);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cropToJpeg).toHaveBeenCalledWith('blob:local-photo', { x: 10, y: 20, width: 300, height: 300 });
    const [path, form, config] = apiClient.put.mock.calls[0];
    expect(path).toBe('/users/me/profile-image');
    expect(form).toBeInstanceOf(FormData);
    expect(form.get('file')).toBeInstanceOf(Blob);
    expect(config.timeout).toBe(60000);
    expect(client.getQueryData(['me']).profileImageUrl).toBe(NEW_URL);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:local-photo');
  });

  it('저장에 실패하면 편집 화면을 닫지 않고 학생용 이유를 적은 뒤 다시 완료를 누를 수 있다', async () => {
    apiClient.put.mockRejectedValue({ response: { status: 503, data: { code: 'USER-024' } } });
    renderPhoto({ profileImageEditable: true, profileImageUrl: null });
    pickFile();

    const editor = await screen.findByRole('dialog', { name: '사진 편집' });
    const done = within(editor).getByRole('button', { name: '완료' });
    await waitFor(() => expect(done).toBeEnabled());
    fireEvent.click(done);

    expect(await within(editor).findByRole('alert')).toHaveTextContent(
      '사진을 처리하는 요청이 많습니다. 잠시 뒤 다시 시도해 주세요.',
    );
    expect(within(editor).getByRole('button', { name: '완료' })).toBeEnabled();
    expect(within(editor).getByRole('button', { name: '취소' })).toBeEnabled();
  });

  it('저장 중에는 완료가 "저장 중"으로 바뀌고 취소와 Esc 로 닫히지 않는다', async () => {
    let resolvePut;
    apiClient.put.mockReturnValue(new Promise(resolve => { resolvePut = resolve; }));
    renderPhoto({ profileImageEditable: true, profileImageUrl: null });
    pickFile();

    const editor = await screen.findByRole('dialog', { name: '사진 편집' });
    const done = within(editor).getByRole('button', { name: '완료' });
    await waitFor(() => expect(done).toBeEnabled());
    fireEvent.click(done);

    expect(await within(editor).findByRole('button', { name: '저장 중' })).toBeDisabled();
    expect(within(editor).getByRole('button', { name: '취소' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: '사진 편집' })).toBeInTheDocument();

    await act(async () => resolvePut({ data: { data: { profileImageUrl: NEW_URL } } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('브라우저가 읽지 못하는 사진이면 편집 영역을 그리지 않고 다른 사진을 고르라고 적는다', async () => {
    loadImage.mockRejectedValue(new Error('image-load-failed'));
    renderPhoto({ profileImageEditable: true, profileImageUrl: null });
    pickFile();

    const editor = await screen.findByRole('dialog', { name: '사진 편집' });
    expect(await within(editor).findByRole('alert')).toHaveTextContent('이 사진은 열 수 없습니다.');
    expect(within(editor).queryByTestId('cropper')).toBeNull();
    expect(within(editor).getByRole('button', { name: '완료' })).toBeDisabled();
  });

  it('너무 큰 원본 파일은 편집 화면을 열지 않고 사진 아래에 이유를 적는다', () => {
    renderPhoto({ profileImageEditable: true, profileImageUrl: null });
    const big = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(big, 'size', { value: 41 * 1024 * 1024 });
    pickFile(big);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('사진 파일이 너무 큽니다.');
  });

  it('사진이 있으면 누를 때 시트에 사진 업로드, 사진 제거, 취소를 이 순서로 보인다', () => {
    renderPhoto({ profileImageEditable: true, profileImageUrl: PHOTO_URL });
    fireEvent.click(screen.getByRole('button', { name: '프로필 사진 변경' }));

    const sheet = screen.getByRole('dialog', { name: '프로필 사진' });
    expect(within(sheet).getAllByRole('button').map(button => button.textContent)).toEqual([
      '사진 업로드',
      '사진 제거',
      '취소',
    ]);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('시트의 사진 업로드는 시트를 닫고 사진 고르기 창을 연다', () => {
    renderPhoto({ profileImageEditable: true, profileImageUrl: PHOTO_URL });
    fireEvent.click(screen.getByRole('button', { name: '프로필 사진 변경' }));
    fireEvent.click(screen.getByRole('button', { name: '사진 업로드' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('사진 제거는 확인 없이 바로 지우고 시트를 닫은 뒤 캐시의 주소를 비운다', async () => {
    apiClient.delete.mockResolvedValue({ data: { data: { profileImageUrl: null } } });
    const { client } = renderPhoto({ userId: 41, profileImageEditable: true, profileImageUrl: PHOTO_URL });
    fireEvent.click(screen.getByRole('button', { name: '프로필 사진 변경' }));
    fireEvent.click(screen.getByRole('button', { name: '사진 제거' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(apiClient.delete).toHaveBeenCalledWith('/users/me/profile-image');
    expect(client.getQueryData(['me']).profileImageUrl).toBeNull();
  });

  // 같은 브라우저를 나눠 쓰는 경우. A 의 응답이 늦게 오는 사이 B 가 로그인해 본인 정보를 받았다.
  const OTHER_ME = { userId: 42, profileImageEditable: true, profileImageUrl: PHOTO_URL };

  const startPendingUpload = async () => {
    let resolvePut;
    apiClient.put.mockReturnValue(new Promise(resolve => { resolvePut = resolve; }));
    const view = renderPhoto({ userId: 41, profileImageEditable: true, profileImageUrl: null });
    pickFile();
    const editor = await screen.findByRole('dialog', { name: '사진 편집' });
    const done = within(editor).getByRole('button', { name: '완료' });
    await waitFor(() => expect(done).toBeEnabled());
    fireEvent.click(done);
    // 요청이 나간 뒤에 계정이 바뀌어야 한다. 요청을 보낼 때의 계정은 onMutate 가 남긴다.
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledTimes(1));
    return { ...view, resolvePut };
  };

  it('올리는 사이 로그아웃 뒤 다른 계정이 로그인했으면 늦게 온 응답을 그 계정의 캐시에 넣지 않는다', async () => {
    const { client, resolvePut } = await startPendingUpload();

    client.clear();
    client.setQueryData(['me'], OTHER_ME);
    await act(async () => resolvePut({ data: { data: { profileImageUrl: NEW_URL } } }));

    // 편집 화면이 닫혔으면 응답 처리(onSuccess)까지 끝난 것이다.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(client.getQueryData(['me'])).toEqual(OTHER_ME);
  });

  it('올리는 사이 다른 탭의 로그인으로 같은 캐시 항목이 다른 계정 정보로 바뀌었으면 늦게 온 응답을 넣지 않는다', async () => {
    const { client, resolvePut } = await startPendingUpload();
    const query = client.getQueryCache().find({ queryKey: ['me'] });

    client.setQueryData(['me'], OTHER_ME);
    expect(client.getQueryCache().find({ queryKey: ['me'] })).toBe(query);
    await act(async () => resolvePut({ data: { data: { profileImageUrl: NEW_URL } } }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(client.getQueryData(['me'])).toEqual(OTHER_ME);
  });

  it('지우는 사이 캐시가 다른 계정 정보로 바뀌었으면 늦게 온 응답으로 그 계정의 사진을 비우지 않는다', async () => {
    let resolveDelete;
    apiClient.delete.mockReturnValue(new Promise(resolve => { resolveDelete = resolve; }));
    const { client } = renderPhoto({ userId: 41, profileImageEditable: true, profileImageUrl: PHOTO_URL });
    fireEvent.click(screen.getByRole('button', { name: '프로필 사진 변경' }));
    fireEvent.click(screen.getByRole('button', { name: '사진 제거' }));
    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledTimes(1));

    client.setQueryData(['me'], OTHER_ME);
    await act(async () => resolveDelete({ data: { data: { profileImageUrl: null } } }));

    // 시트가 닫혔으면 응답 처리(onSuccess)까지 끝난 것이다.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(client.getQueryData(['me'])).toEqual(OTHER_ME);
  });

  it('사진 제거에 실패하면 시트를 닫지 않고 이유를 적는다', async () => {
    apiClient.delete.mockRejectedValue({ response: { status: 500, data: { code: 'SYS-001' } } });
    renderPhoto({ profileImageEditable: true, profileImageUrl: PHOTO_URL });
    fireEvent.click(screen.getByRole('button', { name: '프로필 사진 변경' }));
    fireEvent.click(screen.getByRole('button', { name: '사진 제거' }));

    const sheet = screen.getByRole('dialog', { name: '프로필 사진' });
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('사진을 지우지 못했습니다.');
    expect(within(sheet).getByRole('button', { name: '사진 제거' })).toBeEnabled();
  });

  it('Esc 와 취소, 바깥을 누르면 시트가 닫힌다', () => {
    renderPhoto({ profileImageEditable: true, profileImageUrl: PHOTO_URL });
    const avatar = screen.getByRole('button', { name: '프로필 사진 변경' });

    fireEvent.click(avatar);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(avatar);
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(avatar);
    fireEvent.click(document.querySelector('.profile-sheet-scrim'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('사진을 받지 못하면(주소 만료 등) 기본 그림으로 바꾼다', () => {
    const { container } = renderPhoto({ profileImageEditable: true, profileImageUrl: PHOTO_URL });
    const img = container.querySelector('.profile-avatar-image img');
    expect(img).toHaveAttribute('src', PHOTO_URL);

    fireEvent.error(img);

    expect(container.querySelector('.profile-avatar-image img')).toBeNull();
    expect(container.querySelector('.profile-avatar-image svg')).not.toBeNull();
  });
});
