// ─────────────────────────────────────────────────────────────
// TIMER LOGIC (pure, tested). All times are milliseconds since epoch.
//
// • The SERVER clock is the truth. The browser only estimates the
//   difference ("offset") between its clock and the server's.
// • Each student has an individual countdown (exam duration) that
//   can never go past the window end (+ extra time granted by the teacher).
// • New attempts are allowed only during the first minutes of the
//   window (late-entry rule). Resuming an existing attempt is always
//   allowed while its time is not over.
// • After the end, answers are still accepted during a short grace period.
// ─────────────────────────────────────────────────────────────
import { SETTINGS } from '../config/settings.js';

const MIN = 60_000;

/**
 * Where are we relative to the exam window, for STARTING a new attempt?
 * @returns {'not_open'|'open'|'late'|'closed'}
 */
export function windowStatus({ now, opensAt, closesAt, lateEntryMinutes = SETTINGS.exam.lateEntryMinutes }) {
  if (now < opensAt) return 'not_open';
  if (now >= closesAt) return 'closed';
  if (now > opensAt + lateEntryMinutes * MIN) return 'late';
  return 'open';
}

/** @returns {{ok:boolean, reason?:'not_open'|'late'|'closed'}} */
export function canStart(args) {
  const status = windowStatus(args);
  return status === 'open' ? { ok: true } : { ok: false, reason: status };
}

/** End of an individual attempt: min(start + duration, window end) + extra time. */
export function computeEndsAt({ startedAt, durationMinutes, closesAt, extraSeconds = 0 }) {
  return Math.min(startedAt + durationMinutes * MIN, closesAt) + extraSeconds * 1000;
}

/**
 * Estimates serverClock − clientClock from one request.
 * We assume the server read its clock halfway through the round trip.
 */
export function clockOffset({ serverNow, requestSentAt, responseReceivedAt }) {
  return serverNow - (requestSentAt + responseReceivedAt) / 2;
}

/** Server time estimated from the client clock. */
export function serverNowFrom(clientNow, offset = 0) {
  return clientNow + offset;
}

/** Remaining time shown to the student (never negative). */
export function remainingMs({ endsAt, clientNow, offset = 0 }) {
  return Math.max(0, endsAt - serverNowFrom(clientNow, offset));
}

/** Does the server still accept answers? (end + grace period) */
export function acceptsAnswers({ now, endsAt, graceSeconds = SETTINGS.exam.graceSeconds }) {
  return now <= endsAt + graceSeconds * 1000;
}

/** Should an unfinished attempt be closed automatically (server side)? */
export function isExpired({ now, endsAt, graceSeconds = SETTINGS.exam.graceSeconds }) {
  return !acceptsAnswers({ now, endsAt, graceSeconds });
}

/** 'normal' | 'warning' | 'danger' — colour of the timer chip. */
export function timerLevel(ms, { warningSeconds = SETTINGS.exam.timerWarningSeconds, dangerSeconds = SETTINGS.exam.timerDangerSeconds } = {}) {
  if (ms <= dangerSeconds * 1000) return 'danger';
  if (ms <= warningSeconds * 1000) return 'warning';
  return 'normal';
}

/** "mm:ss" or "h:mm:ss". Seconds are rounded UP so 00:00 means really finished. */
export function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
