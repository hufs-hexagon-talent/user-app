import React from 'react';

import { useAttendanceProcess } from '../../api/inquiry.api';

const dateTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function RecordTime({ at }) {
  return at ? <time dateTime={at}>{dateTime.format(new Date(at))}</time> : null;
}

export default function AttendanceProcess({ reservationId }) {
  const { data, isPending, isError, isFetching, refetch } =
    useAttendanceProcess(reservationId);
  return (
    <section
      aria-label="출석 과정"
      className="min-w-0 border-t border-gray-200 pt-3 text-sm text-gray-800">
      <div className="flex min-h-[44px] items-center justify-between">
        <h2 className="font-semibold text-gray-900">출석 과정</h2>
        {reservationId != null && !isPending && (
          <button
            type="button"
            className="min-h-[44px] px-2 text-sm font-medium text-[#002D56] underline-offset-4 hover:underline"
            disabled={isFetching}
            onClick={() => refetch()}>
            {isFetching ? '조회 중' : isError ? '다시 조회' : '새로고침'}
          </button>
        )}
      </div>
      {reservationId == null ? (
        <p>연결된 예약을 확인할 수 없습니다.</p>
      ) : isError ? (
        <p role="status">출석 기록을 불러오지 못했습니다.</p>
      ) : !data ? (
        <p role="status">출석 기록을 불러오는 중입니다.</p>
      ) : (
        <>
          <ol
            aria-label="출석 과정 네 단계"
            className="divide-y divide-gray-200 border-y border-gray-200 sm:grid sm:grid-cols-4 sm:divide-y-0">
            {data.steps.map(step => (
              <li
                key={step.label}
                className="relative grid grid-cols-[5rem_1fr] items-baseline gap-x-3 py-2 sm:flex sm:flex-col sm:items-center sm:gap-1 sm:px-1 sm:py-4 sm:text-center sm:before:absolute sm:before:inset-x-0 sm:before:top-5 sm:before:border-t sm:before:border-gray-300 sm:first:before:left-1/2 sm:last:before:right-1/2">
                <span
                  aria-hidden="true"
                  className={`relative hidden h-2 w-2 rounded-full border sm:block ${step.at ? 'border-[#002D56] bg-[#002D56]' : 'border-gray-400 bg-white'}`}
                />
                <span className="font-medium">{step.label}</span>
                <div>
                  <span className="font-medium">{step.result}</span>
                  {step.reason && (
                    <span
                      className={`ml-2 break-keep sm:ml-0 sm:block ${step.result === '거절' || step.result === '오류' ? 'text-amber-800' : 'text-gray-600'}`}>
                      {step.reason}
                    </span>
                  )}
                  {step.at && (
                    <div className="text-xs tabular-nums text-gray-600">
                      <RecordTime at={step.at} />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {data.attempts.length > 0 && (
            <details>
              <summary className="cursor-pointer py-3 font-medium text-[#002D56]">
                출석 시도 {data.attempts.length}회
              </summary>
              <ol className="space-y-3 pb-3" aria-label="출석 시도 내역">
                {data.attempts.map((attempt, index) => (
                  <li key={index} className="border-l-2 border-gray-200 pl-3">
                    <p className="font-medium">
                      {index + 1}회 · {attempt.result}
                      {attempt.reason && ` · ${attempt.reason}`}
                    </p>
                    <p className="text-xs leading-5 tabular-nums text-gray-600">
                      QR 인식{' '}
                      {attempt.scannedAt ? (
                        <RecordTime at={attempt.scannedAt} />
                      ) : (
                        '기록 없음'
                      )}
                      <br />
                      출석 처리{' '}
                      {attempt.processedAt ? (
                        <RecordTime at={attempt.processedAt} />
                      ) : (
                        '확인 필요'
                      )}
                      {!attempt.scannedAt && !attempt.processedAt && (
                        <>
                          <br />
                          시도 기록 <RecordTime at={attempt.at} />
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </section>
  );
}
