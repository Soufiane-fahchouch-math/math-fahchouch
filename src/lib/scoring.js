// ─────────────────────────────────────────────────────────────
// SCORING (pure, no browser, fully tested in tests/scoring.test.js)
//
// Rules (SPEC §5):
//   correct answer     → + points of the question
//   wrong answer       → − penalty × points   (penalty default 0.25)
//   "Je ne sais pas"   → 0   (no penalty)
//   no answer          → 0
//   total floored at 0; final score on 20, rounded to 2 decimals.
//   cancelled question → removed from the total (does not count at all).
//
// The SAME rules are implemented server-side in SQL
// (supabase/migrations/0003_functions.sql → grade_attempt).
// ─────────────────────────────────────────────────────────────
import { SETTINGS } from '../config/settings.js';

/** Value stored when the student chooses "Je ne sais pas". */
export const IDK = 'idk';

/** Round half away from zero, avoiding 2.675 → 2.67 float issues. */
export function roundTo(value, decimals = SETTINGS.exam.scoreDecimals) {
  const f = 10 ** decimals;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * f + 1e-9)) / f;
}

/**
 * Grades one answer.
 * @returns {{status:'correct'|'wrong'|'idk'|'blank', points:number}}
 */
export function gradeAnswer(value, correctOption, points = 1, penalty = SETTINGS.exam.defaultPenalty) {
  if (value === null || value === undefined || value === '') return { status: 'blank', points: 0 };
  if (value === IDK) return { status: 'idk', points: 0 };
  if (value === correctOption) return { status: 'correct', points };
  return { status: 'wrong', points: -penalty * points };
}

/**
 * Scores a whole attempt.
 * @param {object} p
 * @param {Array<{id:string, answer:string, points?:number, cancelled?:boolean}>} p.questions
 * @param {Object<string,string|null>} p.answers  questionId → option id | 'idk' | null
 * @param {number} [p.penalty]
 */
export function scoreAttempt({ questions, answers = {}, penalty = SETTINGS.exam.defaultPenalty, scale = SETTINGS.exam.scoreScale, decimals = SETTINGS.exam.scoreDecimals }) {
  if (!Array.isArray(questions)) throw new TypeError('questions must be an array');
  if (!(penalty >= 0 && penalty <= 1)) throw new RangeError('penalty must be between 0 and 1');

  let raw = 0;
  let max = 0;
  const counts = { correct: 0, wrong: 0, skipped: 0, cancelled: 0 };
  const perQuestion = {};

  for (const q of questions) {
    const points = q.points ?? 1;
    if (!(points > 0)) throw new RangeError(`question ${q.id}: points must be > 0`);
    const value = answers[q.id] ?? null;
    if (q.cancelled) {
      counts.cancelled += 1;
      perQuestion[q.id] = { status: 'cancelled', points: 0, value };
      continue;
    }
    max += points;
    const g = gradeAnswer(value, q.answer, points, penalty);
    raw += g.points;
    if (g.status === 'correct') counts.correct += 1;
    else if (g.status === 'wrong') counts.wrong += 1;
    else counts.skipped += 1; // idk + blank
    perQuestion[q.id] = { ...g, value };
  }

  const floored = Math.max(0, raw);
  const score = max > 0 ? roundTo((floored / max) * scale, decimals) : 0;
  return {
    raw: roundTo(raw, 4),
    floored: roundTo(floored, 4),
    max,
    score,
    ...counts,
    total: questions.length - counts.cancelled,
    perQuestion,
  };
}
