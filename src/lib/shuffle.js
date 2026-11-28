// ─────────────────────────────────────────────────────────────
// DETERMINISTIC SHUFFLE from a seed (pure, tested).
// Same seed → same order, so a student who reconnects sees the
// same exam. The server stores the seed with the attempt.
// ─────────────────────────────────────────────────────────────

/** String → 32-bit unsigned integer (cyrb53-style mixing, low 32 bits). */
export function hashSeed(str) {
  let h1 = 0xdeadbeef ^ 0;
  let h2 = 0x41c6ce57 ^ 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

/** Small fast PRNG: returns a function giving floats in [0, 1). */
export function mulberry32(a) {
  let state = a >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  return mulberry32(typeof seed === 'number' ? seed : hashSeed(seed));
}

/** Fisher–Yates shuffle. Returns a NEW array; the input is not modified. */
export function shuffle(array, seed) {
  const rng = createRng(seed);
  const out = array.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Shuffles question order AND the options of each question.
 * Option order uses a per-question seed so it does not depend on question order.
 * "Je ne sais pas" is not an option here: the UI always shows it last.
 */
export function shuffleExam(questions, seed, { shuffleOptions = true } = {}) {
  return shuffle(questions, `${seed}|order`).map((q) => ({
    ...q,
    options: shuffleOptions && Array.isArray(q.options) ? shuffle(q.options, `${seed}|${q.id}`) : q.options,
  }));
}

/** Random seed for a new attempt (non-deterministic). */
export function newSeed() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const a = new Uint32Array(2);
    crypto.getRandomValues(a);
    return `${a[0].toString(36)}${a[1].toString(36)}`;
  }
  return Math.random().toString(36).slice(2);
}
