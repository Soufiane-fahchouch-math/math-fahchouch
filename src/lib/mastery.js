// ─────────────────────────────────────────────────────────────
// PRACTICE & MASTERY RULES (pure, tested).
//   • Mini-bank size depends on the missed question's difficulty:
//     easy 3, medium 4, hard 5 (config).
//   • Practice items are shown from easier to harder.
//   • A skill is MASTERED when the student gets 2 of the last 3
//     practice answers right (config). Once mastered, the badge stays.
// ─────────────────────────────────────────────────────────────
import { SETTINGS } from '../config/settings.js';

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export function miniBankSize(difficulty, sizes = SETTINGS.practice.miniBankSize) {
  const n = sizes[difficulty];
  if (n === undefined) throw new RangeError(`unknown difficulty: ${difficulty}`);
  return n;
}

/** Stable sort easy → medium → hard. */
export function orderByDifficulty(items) {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => DIFFICULTIES.indexOf(a.item.difficulty) - DIFFICULTIES.indexOf(b.item.difficulty) || a.index - b.index)
    .map((x) => x.item);
}

/**
 * @param {boolean[]} results practice answers in chronological order (true = correct)
 */
export function masteryProgress(results, { need = SETTINGS.practice.mastery.need, window = SETTINGS.practice.mastery.window } = {}) {
  const recent = results.slice(-window);
  const correct = recent.filter(Boolean).length;
  return {
    recent,
    correct,
    need,
    window,
    mastered: correct >= need,
    remaining: Math.max(0, need - correct),
  };
}

export function isMastered(results, opts) {
  return masteryProgress(results, opts).mastered;
}

/**
 * Builds the practice list for a skill from the questions a student missed:
 * takes each missed question's mini-bank, trimmed to the size for its
 * difficulty, removes duplicates, orders easy → hard.
 */
export function buildPracticeSet(missedQuestions, sizes = SETTINGS.practice.miniBankSize) {
  const seen = new Set();
  const items = [];
  for (const q of missedQuestions) {
    const bank = (q.miniBank || []).slice(0, miniBankSize(q.difficulty, sizes));
    for (const item of bank) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return orderByDifficulty(items);
}
