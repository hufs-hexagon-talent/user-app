import React, { useId, useState } from 'react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { muiThemeOptions } from '@studyroom/design/mui';
import { ChevronDown, RotateCw } from 'lucide-react';

import './inquiry-form.css';

import { useAttendanceProcess } from '../../api/inquiry.api';

import StatusText from './StatusText';
import StepTrack from './StepTrack';

const attendanceTheme = createTheme(muiThemeOptions);
const clockFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const successfulResults = new Set([
  '생성',
  '발급',
  '인식',
  '출석 완료',
  '이미 출석',
]);

const tone = result => {
  if (successfulResults.has(result)) return 'success';
  if (result === '거절') return 'warning';
  if (result === '오류') return 'danger';
  return 'neutral';
};

function AttendanceTime({ value }) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return <>—</>;
  const parts = Object.fromEntries(
    clockFormat.formatToParts(date).map(part => [part.type, part.value]),
  );
  return (
    <time className="attendance-time" dateTime={value}>
      <span>
        {parts.month}.{parts.day}
      </span>{' '}
      {parts.hour}:{parts.minute}:{parts.second}
    </time>
  );
}

function RecordedReason({ value }) {
  const reason = value?.trim();
  if (!reason) return null;
  const description =
    reason === '출석 가능 시간 전' ? '출석 가능 시간 전 체크인' : reason;
  return <span className="attendance-reason">사유: {description}</span>;
}

function historyDetails(steps, attempts) {
  const events = [];
  const notes = [];

  function addNote(label, result, reason) {
    const text = reason?.trim();
    if (
      text &&
      !notes.some(
        note =>
          note.label === label &&
          note.result === result &&
          note.reason === text,
      )
    ) {
      notes.push({ label, result, reason: text });
    }
  }

  for (const attempt of attempts) {
    if (attempt.scannedAt) {
      events.push({
        at: attempt.scannedAt,
        label: 'QR 인식',
        result: '인식',
        reason: attempt.processedAt ? undefined : attempt.reason,
      });
    }
    if (attempt.processedAt) {
      events.push({
        at: attempt.processedAt,
        label: '출석 처리',
        result: attempt.result,
        reason: attempt.reason,
      });
    } else if (!attempt.scannedAt) {
      if (attempt.at) {
        events.push({
          at: attempt.at,
          label: '출석 관련 기록',
          result: '',
          reason: attempt.reason,
        });
      } else {
        addNote('출석 처리', attempt.result, attempt.reason);
      }
    }
  }

  for (const step of steps) {
    if (!step.at) {
      // 미확인 단계는 시간순 사건으로 만들지 않는다.
      const shownWithAttempt =
        step.label === '출석 처리' &&
        attempts.some(
          attempt =>
            !attempt.processedAt &&
            (attempt.scannedAt || attempt.at) &&
            attempt.result === step.result &&
            attempt.reason?.trim() === step.reason?.trim(),
        );
      if (!shownWithAttempt) addNote(step.label, step.result, step.reason);
      continue;
    }
    const time = Date.parse(step.at);
    const match = events.find(
      entry =>
        Date.parse(entry.at) === time &&
        entry.label === step.label &&
        entry.result === step.result,
    );
    if (!match) {
      events.push({
        at: step.at,
        label: step.label,
        result: step.result,
        reason: step.reason,
      });
    } else if (!match.reason?.trim()) {
      match.reason = step.reason;
    } else if (
      step.reason?.trim() &&
      step.reason.trim() !== match.reason.trim()
    ) {
      addNote(step.label, step.result, step.reason);
    }
  }
  events.sort((left, right) => Date.parse(left.at) - Date.parse(right.at));
  return { events, notes };
}

function eventName(entry) {
  if (entry.label === '출석 처리') return entry.result || entry.label;
  if (entry.label === '예약' && entry.result === '생성') return '예약 생성';
  return entry.label;
}

export default function AttendanceProcess({ reservationId, optional = false }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const query = useAttendanceProcess(reservationId, !optional || open);
  const missingRecords =
    query.data?.steps.some(step => !step.at) ||
    query.data?.attempts.some(attempt => !attempt.processedAt);
  const refreshLabel = query.isError
    ? '출석 기록 다시 조회'
    : '출석 기록 새로고침';
  const { events, notes } = query.data
    ? historyDetails(query.data.steps, query.data.attempts)
    : { events: [], notes: [] };
  const hasDetails = events.length > 0 || notes.length > 0;
  const result = query.data?.steps.find(
    step => step.label === '출석 처리',
  )?.result;
  const showTrack = !optional || open;
  return (
    <ThemeProvider theme={attendanceTheme}>
      <section className="attendance-callout" aria-labelledby={id}>
        <header className="attendance-header">
          <h2 id={id}>{optional ? '출석 기록' : '출석 과정'}</h2>
          <div className="attendance-actions">
            {showTrack &&
              reservationId != null &&
              (query.isError || missingRecords) && (
                <button
                  type="button"
                  className="record-refresh"
                  aria-label={refreshLabel}
                  title={refreshLabel}
                  disabled={query.isFetching}
                  onClick={() => query.refetch()}>
                  <RotateCw size={18} aria-hidden="true" />
                </button>
              )}
            {showTrack && result && (
              <span className="attendance-result">
                <StatusText tone={tone(result)}>{result}</StatusText>
              </span>
            )}
            {(optional || hasDetails) && (
              <button
                type="button"
                className="history-toggle"
                aria-expanded={open}
                aria-controls={id + (optional ? '-body' : '-history')}
                onClick={() => setOpen(value => !value)}>
                {open ? '기록 접기' : '기록 보기'}{' '}
                <ChevronDown size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </header>
        <div id={id + '-body'} hidden={!showTrack} className="attendance-body">
          {reservationId == null ? (
            <p role="status" className="attendance-notice">
              연결된 예약을 확인할 수 없습니다.
            </p>
          ) : query.isError && !query.data ? (
            <p role="status" className="attendance-notice">
              출석 기록을 불러오지 못했습니다.
            </p>
          ) : !query.data ? (
            <p role="status" className="attendance-notice">
              출석 기록을 불러오는 중입니다.
            </p>
          ) : (
            <>
              {query.isError && (
                <p role="status" className="attendance-notice">
                  최근 기록을 불러오지 못했습니다.
                </p>
              )}
              <StepTrack
                aria-label="출석 과정 네 단계"
                steps={query.data.steps.map(step => ({
                  title:
                    step.label === '예약' && step.result === '생성'
                      ? '예약 생성'
                      : step.label,
                  colorTitle:
                    Boolean(step.at) && successfulResults.has(step.result),
                  at: step.at ? <AttendanceTime value={step.at} /> : '—',
                  recorded: step.at != null,
                  result:
                    step.label === '출석 처리' ||
                    (step.at && ['생성', '발급', '인식'].includes(step.result))
                      ? ''
                      : step.result,
                  tone: tone(step.result),
                }))}
              />
              {hasDetails && (
                <div
                  id={id + '-history'}
                  hidden={!open}
                  className="record-details">
                  {events.length > 0 && (
                    <ol aria-label="시간순 출석 기록" className="event-history">
                      {events.map((entry, index) => (
                        <li key={entry.at + ':' + index}>
                          <AttendanceTime value={entry.at} />
                          <div>
                            <StatusText tone={tone(entry.result)}>
                              {eventName(entry)}
                            </StatusText>
                            <RecordedReason value={entry.reason} />
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                  {notes.map(note => (
                    <div
                      className="record-note"
                      key={[note.label, note.result, note.reason].join(' ')}>
                      <span>{note.label}</span>
                      <div>
                        <StatusText tone={tone(note.result)}>
                          {note.result}
                        </StatusText>
                        <RecordedReason value={note.reason} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </ThemeProvider>
  );
}
