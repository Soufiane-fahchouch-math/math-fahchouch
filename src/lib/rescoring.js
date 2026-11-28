// ─────────────────────────────────────────────────────────────
// RESCORING (pure, tested): after an exam the teacher may
//   • cancel a question (it no longer counts for anybody), or
//   • change its correct answer (key error).
// All attempts are then recalculated with the same scoring rules.
// ─────────────────────────────────────────────────────────────
import { scoreAttempt } from './scoring.js';

/**
 * Returns a NEW question list with the changes applied.
 * @param {Array} questions
 * @param {{cancel?:string[], restore?:string[], keyChanges?:Object<string,string>}} changes
 */
export function applyChanges(questions, { cancel = [], restore = [], keyChanges = {} } = {}) {
  const ids = new Set(questions.map((q) => q.id));
  for (const id of [...cancel, ...restore, ...Object.keys(keyChanges)]) {
    if (!ids.has(id)) throw new RangeError(`unknown question: ${id}`);
  }
  return questions.map((q) => {
    let next = { ...q };
    if (cancel.includes(q.id)) next.cancelled = true;
    if (restore.includes(q.id)) next.cancelled = false;
    if (keyChanges[q.id] !== undefined) {
      const newKey = keyChanges[q.id];
      if (Array.isArray(q.options) && !q.options.some((o) => o.id === newKey)) {
        throw new RangeError(`question ${q.id}: option ${newKey} does not exist`);
      }
      next.answer = newKey;
    }
    return next;
  });
}

/**
 * Recalculates every attempt.
 * @param {{questions:Array, attempts:Array<{id:string, answers:object, score?:number}>, penalty:number, changes?:object}} p
 * @returns {{questions:Array, results:Array<{attemptId, before, after, delta, detail}>}}
 */
export function rescoreAttempts({ questions, attempts, penalty, changes = {} }) {
  const updated = applyChanges(questions, changes);
  const results = attempts.map((a) => {
    const before = a.score ?? scoreAttempt({ questions, answers: a.answers, penalty }).score;
    const detail = scoreAttempt({ questions: updated, answers: a.answers, penalty });
    return { attemptId: a.id, before, after: detail.score, delta: Math.round((detail.score - before) * 100) / 100, detail };
  });
  return { questions: updated, results };
}
