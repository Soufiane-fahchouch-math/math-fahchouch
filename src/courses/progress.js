// Course progress, stored ON THIS DEVICE ONLY (localStorage, no account).
//   • exercises: result of each QCM  (key "<lesson>#<exerciseId>")
//   • paragraphs: "understood" / "not_understood" per §  (key "<lesson>#<paragraphId>")
//   • favorites: lessons and paragraphs marked with a star
//   • practice: Entraînement result per Sous-partie (key "<f/n/m/c/partie>#<sous-partie>")
//   • sessions: unfinished Entraînement sessions, to « Reprendre » (key = session key)
// Pure helpers take/return plain objects so they can be tested in Node.

const KEY = 'mcf.courseProgress.v1';
export const UNDERSTOOD = 'understood';
export const NOT_UNDERSTOOD = 'not_understood';

export const emptyProgress = () => ({ exercises: {}, paragraphs: {}, favorites: {}, lastLesson: null, practice: {}, sessions: {}, lastPractice: null });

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

// ── Entraînement (practice chapters) ─────────────────────────
export function chapterKey(f, n, m, c) { return `${f}/${n}/${m}/${c}`; }
export function spKey(chapterK, lessonId, paraId) { return `${chapterK}/${lessonId}#${paraId}`; }
export function sessionKey(chapterK, scope) { return `${chapterK}?${scope}`; }

/** End of a Sous-partie: done mark + last score {ok, ko, skipped, total}. */
export function recordPractice(p, key, score, at = Date.now()) {
  p.practice = p.practice || {};
  p.practice[key] = { done: true, last: { ok: score.ok, ko: score.ko, skipped: score.skipped, total: score.total }, at };
  return p;
}

/** Saves (or clears with null) an unfinished session: {scope, seed, cursor, results, …}. */
export function saveSession(p, key, session, info = {}, at = Date.now()) {
  p.sessions = p.sessions || {};
  if (!session) { delete p.sessions[key]; return p; }
  p.sessions[key] = { scope: session.scope, seed: session.seed, cursor: session.cursor, results: session.results, ...info, at };
  if (info.href) p.lastPractice = { key, href: info.href, title: info.title || '', at };
  return p;
}

/** Status of a Partie: Sous-parties done / total, and the score summed over the last attempts. */
export function partieStatus(p, chapterK, lessonId, lesson) {
  // Only Sous-parties that offer questions count (an empty one shows « Bientôt disponible »).
  const paras = (lesson.paragraphs || []).filter((para) => (para.exercises || []).length + (para.problems || []).length > 0);
  const rows = paras.map((para) => p.practice?.[spKey(chapterK, lessonId, para.id)]).filter(Boolean);
  const ok = rows.reduce((n, r) => n + r.last.ok, 0);
  const asked = rows.reduce((n, r) => n + r.last.total, 0);
  return { done: rows.length, total: paras.length, complete: paras.length > 0 && rows.length === paras.length, ok, asked };
}
