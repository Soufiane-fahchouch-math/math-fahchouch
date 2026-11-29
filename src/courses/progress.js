// Course progress, stored ON THIS DEVICE ONLY (localStorage, no account).
//   • exercises: result of each QCM  (key "<lesson>#<exerciseId>")
//   • paragraphs: "understood" / "not_understood" per §  (key "<lesson>#<paragraphId>")
//   • favorites: lessons and paragraphs marked with a star
// Pure helpers take/return plain objects so they can be tested in Node.

const KEY = 'mcf.courseProgress.v1';
export const UNDERSTOOD = 'understood';
export const NOT_UNDERSTOOD = 'not_understood';

export const emptyProgress = () => ({ exercises: {}, paragraphs: {}, favorites: {}, lastLesson: null });

export function lessonKey(f, n, m, c, l) { return `${f}/${n}/${m}/${c}/${l}`; }
export function itemKey(lessonK, id) { return `${lessonK}#${id}`; }

function storage() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }

export function loadProgress() {
  try {
    const raw = storage()?.getItem(KEY);
    return raw ? { ...emptyProgress(), ...JSON.parse(raw) } : emptyProgress();
  } catch { return emptyProgress(); }
}

export function saveProgress(p) {
  try { storage()?.setItem(KEY, JSON.stringify(p)); } catch { /* full or blocked */ }
}

/** Update helper: loads, applies fn, saves, returns the new progress. */
export function updateProgress(fn) {
  const p = loadProgress();
  fn(p);
  saveProgress(p);
  return p;
}

// ── pure helpers ────────────────────────────────────────────
export function recordExercise(p, key, correct, at = Date.now()) {
  const prev = p.exercises[key];
  p.exercises[key] = { ok: !!correct, tries: (prev?.tries || 0) + 1, firstOk: prev ? prev.firstOk : !!correct, at };
  return p;
}

/** Toggle: clicking the same state again clears it. */
export function setParagraphState(p, key, state, at = Date.now()) {
  if (p.paragraphs[key]?.state === state) delete p.paragraphs[key];
  else p.paragraphs[key] = { state, at };
  return p;
}

export function toggleFavorite(p, key, info, at = Date.now()) {
  if (p.favorites[key]) delete p.favorites[key];
  else p.favorites[key] = { ...info, at };
  return p;
}

/** Progress of one lesson: § understood / total, QCM solved / total. */
export function lessonProgress(p, lessonK, lesson) {
  const paras = lesson.paragraphs || [];
  const exercises = paras.flatMap((para) => para.exercises || []);
  const understood = paras.filter((para) => p.paragraphs[itemKey(lessonK, para.id)]?.state === UNDERSTOOD).length;
  const notUnderstood = paras.filter((para) => p.paragraphs[itemKey(lessonK, para.id)]?.state === NOT_UNDERSTOOD).length;
  const solved = exercises.filter((ex) => p.exercises[itemKey(lessonK, ex.id)]?.ok).length;
  const total = paras.length;
  return {
    paragraphs: total, understood, notUnderstood,
    exercises: exercises.length, solved,
    percent: total ? Math.round((understood / total) * 100) : 0,
  };
}

/** Totals over many lessons [{key, lesson}] for the home screen. */
export function overallProgress(p, lessons) {
  return lessons.reduce((acc, { key, lesson }) => {
    const lp = lessonProgress(p, key, lesson);
    acc.paragraphs += lp.paragraphs; acc.understood += lp.understood; acc.notUnderstood += lp.notUnderstood;
    acc.exercises += lp.exercises; acc.solved += lp.solved;
    if (lp.understood || lp.notUnderstood || lp.solved) acc.started += 1;
    return acc;
  }, { paragraphs: 0, understood: 0, notUnderstood: 0, exercises: 0, solved: 0, started: 0, lessons: lessons.length });
}

/** Paragraphs marked "not understood", newest first (to review). */
export function toReview(p) {
  return Object.entries(p.paragraphs)
    .filter(([, v]) => v.state === NOT_UNDERSTOOD)
    .sort((a, b) => b[1].at - a[1].at)
    .map(([key, v]) => ({ key, ...v }));
}
