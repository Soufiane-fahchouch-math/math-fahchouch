// ─────────────────────────────────────────────────────────────
// LEAVE-TAB RULE — small state machine (pure, tested).
//
//   active ──leave──▶ warned ──leave──▶ closed
//
// 1st time the student leaves the tab/app → warning.
// 2nd time → attempt closed (scored on answers saved so far).
// Two "leave" events very close together (e.g. blur + visibilitychange
// for the same action) count once.
// This is a UX helper: the server keeps its own counter (record_leave)
// and the server's decision always wins (see syncLeave).
// ─────────────────────────────────────────────────────────────
import { SETTINGS } from '../config/settings.js';

export function initialLeaveState() {
  return { count: 0, status: 'active', lastAt: null };
}

function statusFor(count, limit) {
  if (count >= limit) return 'closed';
  if (count >= 1) return 'warned';
  return 'active';
}

/**
 * @param {{count:number,status:string,lastAt:number|null}} state
 * @param {{type:'leave', at:number}} event
 * @returns {{state:object, effect:'warn'|'close'|'none'}}
 */
export function leaveReducer(state, event, { limit = SETTINGS.exam.leaveLimit, debounceMs = SETTINGS.exam.leaveDebounceMs } = {}) {
  if (event.type !== 'leave' || state.status === 'closed') return { state, effect: 'none' };
  if (state.lastAt !== null && event.at - state.lastAt < debounceMs) return { state, effect: 'none' };
  const count = state.count + 1;
  const status = statusFor(count, limit);
  return {
    state: { count, status, lastAt: event.at },
    effect: status === 'closed' ? 'close' : 'warn',
  };
}

/** Align the local state with the count returned by the server. */
export function syncLeave(state, serverCount, { limit = SETTINGS.exam.leaveLimit } = {}) {
  const count = Math.max(state.count, serverCount);
  return { ...state, count, status: statusFor(count, limit) };
}
