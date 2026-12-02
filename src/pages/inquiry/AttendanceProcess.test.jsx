import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useAttendanceProcess } from '../../api/inquiry.api';
import AttendanceProcess from './AttendanceProcess';

vi.mock('../../api/inquiry.api', () => ({ useAttendanceProcess: vi.fn() }));

const early = '2026-11-30T04:39:02Z';
const onTime = '2026-11-30T05:01:12Z';

it('대표 출석 결과를 유지하고 거절 사유는 시간순 기록을 펼쳐야 보인다', () => {
  useAttendanceProcess.mockReturnValue({
    data: {
      steps: [{ label: '출석 처리', at: onTime, result: '출석 완료' }],
      attempts: [
        { processedAt: onTime, result: '출석 완료' },
        { processedAt: early, result: '거절', reason: '출석 가능 시간 전' },
      ],
    },
  });
  render(<AttendanceProcess reservationId={10} />);
  const toggle = screen.getByRole('button', { name: '기록 보기' });
  expect(
    screen.getByText('출석 완료', { selector: '.attendance-result span' }),
  ).toBeVisible();
  expect(screen.queryByText(/사유:/)).not.toBeVisible();
  fireEvent.click(toggle);
  const rows = within(
    screen.getByRole('list', { name: '시간순 출석 기록' }),
  ).getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent('거절');
  expect(rows[0]).toHaveTextContent('사유: 출석 가능 시간 전 체크인');
  expect(rows[1]).toHaveTextContent('출석 완료');
});

it('시설·기타의 기록은 펼칠 때 조회하고 확인되지 않은 단계에 시각을 만들지 않는다', () => {
  useAttendanceProcess.mockReturnValue({
    data: {
      steps: [
        {
          label: '출석 처리',
          at: null,
          result: '확인 필요',
          reason: '처리 기록이 없습니다.',
        },
      ],
      attempts: [],
    },
  });
  render(<AttendanceProcess reservationId={20} optional />);
  expect(useAttendanceProcess).toHaveBeenLastCalledWith(20, false);
  expect(screen.queryByRole('list')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '기록 보기' }));
  expect(useAttendanceProcess).toHaveBeenLastCalledWith(20, true);
  expect(screen.getByText('사유: 처리 기록이 없습니다.')).toBeVisible();
  expect(
    screen.queryByRole('list', { name: '시간순 출석 기록' }),
  ).not.toBeInTheDocument();
});

it('지연된 인식의 사유를 중복 표시하지 않고 재조회 실패에도 이미 받은 기록을 유지한다', () => {
  const refetch = vi.fn();
  const reason = '출석 처리 결과가 아직 확인되지 않았습니다.';
  useAttendanceProcess.mockReturnValue({
    isError: true,
    refetch,
    data: {
      steps: [
        { label: 'QR 인식', at: early, result: '인식' },
        { label: '출석 처리', at: null, result: '확인 필요', reason },
      ],
      attempts: [
        { scannedAt: early, processedAt: null, result: '확인 필요', reason },
      ],
    },
  });
  render(<AttendanceProcess reservationId={20} />);
  expect(screen.getByText('최근 기록을 불러오지 못했습니다.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '기록 보기' }));
  expect(screen.getAllByText('사유: ' + reason)).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: '출석 기록 다시 조회' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});
