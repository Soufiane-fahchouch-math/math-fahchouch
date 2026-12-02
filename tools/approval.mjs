// Approval of practice questions, ONE BY ONE, by the teacher (local only).
//
//   drafts/<f>/<n>/<m>/<chapter>/<partie>.json   every question (drafts included) — NEVER deployed
//   drafts/approved.json                          the questions the teacher approved
//   courses/<f>/<n>/<m>/<chapter>/<partie>.json   GENERATED: approved questions only (what students see)
//
// An approval stores a fingerprint (hash) of the question. If the question is
// changed afterwards (text, choices, correction…), the approval no longer
// matches and the question goes back to "à relire": it disappears from the
// student site until the teacher approves the new version.
import { createHash } from 'node:crypto';

export const APPROVED_SCHEMA = 'mcf-approved/1';

/** JSON with sorted keys: the same content always gives the same text. */
export function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** Fingerprint of a question, ignoring its review field. */
export function itemHash(item) {
  const { review, ...rest } = item || {};
  return createHash('sha256').update(stableStringify(rest)).digest('hex').slice(0, 16);
}

/** "sm/1bac/maths/ensembles-applications/partie-1-ensembles#p1-1-q1" */
export const itemKey = (lessonPath, itemId) => `${lessonPath}#${itemId}`;
/** "sm/1bac/maths/ensembles-applications/partie-1-ensembles.json" → without ".json" */
export const lessonPathOf = (relFile) => relFile.replace(/\.json$/, '');

export function emptyApproved() {
  return { schema: APPROVED_SCHEMA, _note: 'Questions approuvées par le professeur (une par une). Ne pas modifier à la main : utiliser tools/review.html ou « node tools/publish-approved.mjs --approve <id> ». Guide : docs/GUIDE_RELECTURE.md', approved: {} };
}

export function validateApproved(a) {
  const errors = [];
  if (!a || a.schema !== APPROVED_SCHEMA) return [`approved.json: schema doit être « ${APPROVED_SCHEMA} »`];
  if (!a.approved || typeof a.approved !== 'object' || Array.isArray(a.approved)) return ['approved.json: approved doit être un objet { clé: { hash, at } }'];
  for (const [k, v] of Object.entries(a.approved)) {
    if (!/^[a-z0-9/-]+#[a-z0-9-]+$/.test(k)) errors.push(`approved.json: clé invalide « ${k} »`);
    if (!/^[0-9a-f]{16}$/.test(v?.hash || '')) errors.push(`approved.json: ${k}: hash invalide`);
  }
  return errors;
}

/** Every question of a lesson: [{ id, kind: 'qcm'|'problem', item, para }] */
export function lessonItems(lesson) {
  return (lesson.paragraphs || []).flatMap((p) => [
    ...(p.exercises || []).map((item) => ({ id: item.id, kind: 'qcm', item, para: p })),
    ...(p.problems || []).map((item) => ({ id: item.id, kind: 'problem', item, para: p })),
  ]);
}

/** State of one question: 'approved' | 'stale' (changed since approval) | 'draft'. */
export function itemState(approved, key, item) {
  const a = approved?.approved?.[key];
  if (!a) return 'draft';
  return a.hash === itemHash(item) ? 'approved' : 'stale';
}

/**
 * Student version of a draft lesson: approved questions only, each marked
 * review.status "approved". A Sous-partie can end up empty (« Bientôt disponible »).
 */
export function publishLesson(draft, lessonPath, approved) {
  const stats = { approved: 0, stale: [], draft: 0 };
  const keep = (item) => {
    const st = itemState(approved, itemKey(lessonPath, item.id), item);
    if (st === 'approved') { stats.approved += 1; return true; }
    if (st === 'stale') stats.stale.push(item.id); else stats.draft += 1;
    return false;
  };
  const lesson = {
    ...draft,
    review: { status: 'approved' },
    paragraphs: (draft.paragraphs || []).map((p) => {
      const out = { ...p, exercises: (p.exercises || []).filter(keep).map((ex) => ({ ...ex, review: { status: 'approved' } })) };
      if (p.problems !== undefined) out.problems = p.problems.filter(keep).map((pb) => ({ ...pb, review: { status: 'approved' } }));
      return out;
    }),
  };
  return { lesson, stats };
}

/** Resolves "p1-1-q1" or a full key against the known keys. */
export function resolveKey(input, knownKeys) {
  if (knownKeys.includes(input)) return input;
  const hits = knownKeys.filter((k) => k.endsWith(`#${input}`));
  if (hits.length === 1) return hits[0];
  throw new Error(hits.length ? `« ${input} » est ambigu : ${hits.join(', ')}` : `question « ${input} » introuvable dans drafts/`);
}
