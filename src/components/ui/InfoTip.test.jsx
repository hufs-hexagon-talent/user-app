import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import InfoTip from './InfoTip';

const HINT = '연결한 예약은 다른 예약으로 바꿀 수만 있습니다.';

const renderTip = () =>
  render(
    <div>
      <InfoTip>{HINT}</InfoTip>
      <button type="button">바깥</button>
    </div>,
  );

const tipButton = () => screen.getByRole('button', { name: '설명' });

describe('InfoTip', () => {
  it('처음에는 설명 문장을 그리지 않고 아이콘 버튼만 둔다', () => {
    renderTip();
    expect(tipButton()).toHaveAttribute('type', 'button');
    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('마우스를 올리면 열리고 버튼의 설명으로 연결되며, 떠나면 닫힌다', async () => {
    renderTip();
    fireEvent.mouseEnter(tipButton());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(HINT);
    expect(tipButton()).toHaveAccessibleDescription(HINT);
    fireEvent.mouseLeave(tipButton());
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('키보드 초점을 받으면 열리고 초점이 빠지면 닫힌다', async () => {
    renderTip();
    fireEvent.focus(tipButton());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(HINT);
    fireEvent.blur(tipButton());
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  // 손가락이나 마우스로 누른 것(detail 1)은 바깥을 누를 때까지 남는다.
  it('눌러서 연 설명은 마우스가 떠나도 남고, 바깥을 누르면 닫힌다', async () => {
    renderTip();
    fireEvent.mouseEnter(tipButton());
    fireEvent.click(tipButton(), { detail: 1 });
    fireEvent.mouseLeave(tipButton());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(HINT);
    fireEvent.click(screen.getByRole('button', { name: '바깥' }));
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  // 휴대폰은 누를 때 mouseenter 를 흉내 내지만, 바깥을 눌러도 mouseleave 를 보내지 않는 기기가 있다.
  it('손가락으로 연 설명은 mouseleave 없이도 바깥을 누르면 닫힌다', async () => {
    renderTip();
    fireEvent.mouseEnter(tipButton());
    fireEvent.click(tipButton(), { detail: 1 });
    expect(await screen.findByRole('tooltip')).toHaveTextContent(HINT);
    fireEvent.click(screen.getByRole('button', { name: '바깥' }));
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('눌러서 연 설명은 초점이 다른 곳에 있어도 Esc 로 닫힌다', async () => {
    renderTip();
    fireEvent.click(tipButton(), { detail: 1 });
    expect(await screen.findByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  // Enter, Space 로 누른 클릭은 detail 이 0 이다. 초점이 빠지면 닫혀야 한다.
  it('키보드로 누른 설명은 남기지 않아 초점이 빠지면 닫힌다', async () => {
    renderTip();
    fireEvent.click(tipButton(), { detail: 0 });
    expect(await screen.findByRole('tooltip')).toBeInTheDocument();
    fireEvent.blur(tipButton());
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('label 로 버튼의 접근 이름을 바꿀 수 있다', () => {
    render(<InfoTip label="연결 안내">{HINT}</InfoTip>);
    expect(
      screen.getByRole('button', { name: '연결 안내' }),
    ).toBeInTheDocument();
  });
});
