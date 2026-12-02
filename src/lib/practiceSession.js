// ENTRAÎNEMENT — pure session logic (no DOM, tested in Node).
//
// A practice chapter = Parties (lesson files) → Sous-parties (paragraphs).
// A session walks through "steps":
//   { kind: 'qcm',     lessonId, para, ex }   one QCM (6 choices, Passer allowed)
//   { kind: 'problem', lessonId, para, pb }   one proof exercise (méthode + correction)
//   { kind: 'summary', lessonId, para }       end of a Sous-partie: score x / n
// The steps are rebuilt from (scope, seed), so a saved cursor stays valid
// ("Reprendre") as long as the content does not change.
import { shuffle } from './shuffle.js';

export const SCOPE_ALL = 'all';

/** 'all' | 'partie:<lessonId>' | 'sp:<lessonId>/<paragraphId>' → filter. */
export function parseScope(scope = SCOPE_ALL) {
  const s = String(scope || SCOPE_ALL);
  if (s.startsWith('partie:')) return { type: 'partie', lessonId: s.slice(7) };
  if (s.startsWith('sp:')) {
    const [lessonId, paraId] = s.slice(3).split('/');
    return { type: 'sp', lessonId, paraId };
  }
  return { type: 'all' };
}

export const spScope = (lessonId, paraId) => `sp:${lessonId}/${paraId}`;
export const partieScope = (lessonId) => `partie:${lessonId}`;

/**
 * @param {{id:string, lesson:object}[]} parts  Parties in order
 * @param {string} scope
 * @param {string|null} seed  null = content order; a seed = questions shuffled inside each Sous-partie ("Refaire")
 */
export function buildSteps(parts, scope = SCOPE_ALL, seed = null) {
  const sc = parseScope(scope);
  const steps = [];
  for (const { id, lesson } of parts) {
    if (sc.type !== 'all' && sc.lessonId !== id) continue;
    for (const para of lesson.paragraphs || []) {
      if (sc.type === 'sp' && sc.paraId !== para.id) continue;
      if (!(para.exercises || []).length && !(para.problems || []).length) continue; // « Bientôt disponible »
      const qcms = seed ? shuffle(para.exercises || [], `${seed}|${id}|${para.id}`) : (para.exercises || []);
      qcms.forEach((ex) => steps.push({ kind: 'qcm', lessonId: id, para, ex }));
      (para.problems || []).forEach((pb) => steps.push({ kind: 'problem', lessonId: id, para, pb }));
      steps.push({ kind: 'summary', lessonId: id, para });
    }
  }
  return steps;
}

/**
 * Mixed test for a devoir: `count` QCMs drawn from all the listed parts,
 * no summaries, no proof exercises. Deterministic for a given seed.
 */
export function buildMixedSteps(parts, count, seed) {
  const all = parts.flatMap(({ id, lesson }) => (lesson.paragraphs || []).flatMap((para) => (para.exercises || []).map((ex) => ({ kind: 'qcm', lessonId: id, para, ex }))));
  const picked = shuffle(all, `${seed}|mix`).slice(0, Math.max(1, Math.min(count || all.length, all.length)));
  return picked.length ? [...picked, { kind: 'summary', lessonId: null, para: null, final: true }] : [];
}

export const stepKey = (step) => (step.kind === 'qcm' ? `${step.lessonId}#${step.ex.id}` : step.kind === 'problem' ? `${step.lessonId}#${step.pb.id}` : `${step.lessonId}#${step.para?.id}#end`);

export function newSession(scope, seed = null) {
  return { scope, seed, cursor: 0, results: {}, startedAt: Date.now() };
}

/** First answer counts (a retry after the correction does not change the score). */
export function recordAnswer(session, step, outcome) {
  const key = stepKey(step);
  if (!(key in session.results)) session.results[key] = outcome; // 'ok' | 'ko' | 'skip' | 'seen'
  return session;
}

export function advance(session, steps) {
  session.cursor = Math.min(session.cursor + 1, steps.length);
  return session;
}

export const isFinished = (session, steps) => session.cursor >= steps.length;

/** Score of the QCMs before index `end` that belong to the same Sous-partie as steps[end] (or all of them for a mixed test). */
export function scoreFor(session, steps, end) {
  const target = steps[end];
  const qcms = steps.slice(0, end).filter((s) => s.kind === 'qcm' && (target?.final || (s.lessonId === target?.lessonId && s.para?.id === target?.para?.id)));
  const out = { ok: 0, ko: 0, skipped: 0, total: qcms.length };
  qcms.forEach((s) => {
    const r = session.results[stepKey(s)];
    if (r === 'ok') out.ok += 1;
    else if (r === 'ko') out.ko += 1;
    else out.skipped += 1;
  });
  return out;
}

/** Position to resume a saved session; 0 if the content changed (cursor out of range). */
export function resumeCursor(saved, steps) {
  if (!saved || !Number.isInteger(saved.cursor) || saved.cursor < 0 || saved.cursor >= steps.length) return 0;
  return saved.cursor;
}

/** "3 / 12" counter over QCMs + problems only. */
export function questionCounter(steps, cursor) {
  const asked = steps.filter((s) => s.kind !== 'summary');
  const done = steps.slice(0, cursor).filter((s) => s.kind !== 'summary').length;
  return { current: Math.min(done + 1, asked.length), total: asked.length };
}
