// ─────────────────────────────────────────────────────────────
// CLASS STATISTICS & SUSPICIOUS SIGNALS (pure, tested).
// Signals are NEUTRAL hints for the teacher's judgment, never proof.
// ─────────────────────────────────────────────────────────────
import { IDK, roundTo } from './scoring.js';
import { SETTINGS } from '../config/settings.js';

/** Average of scores (2 decimals), null if no attempt. */
export function classAverage(scores) {
  const list = scores.filter((s) => typeof s === 'number');
  if (!list.length) return null;
  return roundTo(list.reduce((a, b) => a + b, 0) / list.length, 2);
}

/**
 * Per-question rates over submitted attempts.
 * @returns {Array<{questionId, answered, wrongRate, idkRate, correctRate, choices:Object<string,number>}>}
 */
export function questionStats(questions, attempts) {
  return questions.map((q) => {
    const choices = {};
    let correct = 0; let wrong = 0; let idk = 0;
    for (const a of attempts) {
      const v = a.answers?.[q.id] ?? null;
      if (v === null) { idk += 1; continue; } // blank counted like "don't know"
      choices[v] = (choices[v] || 0) + 1;
      if (v === IDK) idk += 1;
      else if (v === q.answer) correct += 1;
      else wrong += 1;
    }
    const n = attempts.length || 1;
    return {
      questionId: q.id,
      answered: attempts.length,
      correctRate: roundTo(correct / n, 4),
      wrongRate: roundTo(wrong / n, 4),
      idkRate: roundTo(idk / n, 4),
      choices,
    };
  });
}

/** Most-missed questions (wrong + don't know), highest first. */
export function mostMissed(questions, attempts, limit = 5) {
  return questionStats(questions, attempts)
    .map((s) => ({ ...s, missRate: roundTo(s.wrongRate + s.idkRate, 4) }))
    .sort((a, b) => b.missRate - a.missRate)
    .slice(0, limit);
}

/**
 * How often each misconception was chosen.
 * questions[i].misconceptions = { optionId: "note" }
 */
export function misconceptionCounts(questions, attempts) {
  const out = [];
  for (const q of questions) {
    for (const [optionId, note] of Object.entries(q.misconceptions || {})) {
      const count = attempts.filter((a) => a.answers?.[q.id] === optionId).length;
      if (count > 0) out.push({ questionId: q.id, optionId, note, count });
    }
  }
  return out.sort((a, b) => b.count - a.count);
}

/**
 * Suspicious signals:
 *  • 'fast'      finished in less than X% of the allowed time
 *  • 'sameWrong' two students share ≥ N identical WRONG answers
 */
export function suspiciousSignals(attempts, questions, { durationMinutes, fastRatio = SETTINGS.exam.suspiciousFastRatio, sameWrongMin = SETTINGS.exam.suspiciousSameWrongMin } = {}) {
  const signals = [];
  const limitMs = durationMinutes * 60_000 * fastRatio;
  for (const a of attempts) {
    const timed = typeof a.startedAt === 'number' && typeof a.submittedAt === 'number';
    if (timed && a.submitReason === 'manual' && a.submittedAt - a.startedAt < limitMs) {
      signals.push({ type: 'fast', attemptIds: [a.id], minutes: roundTo((a.submittedAt - a.startedAt) / 60_000, 1) });
    }
  }
  const wrongOf = (a) => questions.filter((q) => {
    const v = a.answers?.[q.id];
    return v && v !== IDK && v !== q.answer;
  }).map((q) => `${q.id}:${a.answers[q.id]}`);
  for (let i = 0; i < attempts.length; i++) {
    const wi = new Set(wrongOf(attempts[i]));
    if (wi.size < sameWrongMin) continue;
    for (let j = i + 1; j < attempts.length; j++) {
      const shared = wrongOf(attempts[j]).filter((x) => wi.has(x));
      if (shared.length >= sameWrongMin) {
        signals.push({ type: 'sameWrong', attemptIds: [attempts[i].id, attempts[j].id], count: shared.length });
      }
    }
  }
  return signals;
}
