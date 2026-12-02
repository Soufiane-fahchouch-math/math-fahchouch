// ─────────────────────────────────────────────────────────────
// DEVOIRS — « Préparer le devoir » / « Préparer le devoir maison » (pure, tested).
// Data: devoirs/catalog.json (guide: docs/GUIDE_RESSOURCES.md)
//   type 'devoir'        : a mixed practice test drawn from the listed
//                          practice chapters (no timer, no grade)
//   type 'devoir-maison' : preliminary Sous-parties to practise first, and a
//                          link to the devoir in Ressources
// Never put an exam question or a correction here: it only POINTS to
// practice content that is already public.
// ─────────────────────────────────────────────────────────────
export const DEVOIR_TYPES = ['devoir', 'devoir-maison'];
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** "<chapter>/<partie>#<sous-partie>" */
export const PRELIM_RE = /^[a-z0-9-]+\/[a-z0-9-]+#[a-z0-9-]+$/;

const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

export function parsePrelim(ref) {
  const [path, paraId] = String(ref).split('#');
  const [chapter, lessonId] = path.split('/');
  return { chapter, lessonId, paraId };
}

/**
 * @param {object} cat
 * @param {{ resourceIds?: Set<string>, sousParties?: Set<string>, chapters?: Set<string> }} known
 *   chapters: "<f>/<n>/<m>/<chapter>" of practice chapters; sousParties: "<f>/<n>/<m>/<chapter>/<partie>#<sp>"
 */
export function validateDevoirs(cat, known = {}) {
  const errors = [];
  if (!isObj(cat) || cat.schema !== 'mcf-devoirs/1') return ['devoirs: schema doit être « mcf-devoirs/1 »'];
  if (!Array.isArray(cat.items)) return ['devoirs: items doit être une liste'];
  const seen = new Set();
  cat.items.forEach((it, i) => {
    const w = `devoir[${i + 1}]${it?.id ? ` (${it.id})` : ''}`;
    if (!nonEmpty(it?.id) || !ID_RE.test(it.id)) errors.push(`${w}: id invalide (minuscules, chiffres, tirets)`);
    else if (seen.has(it.id)) errors.push(`${w}: id en double`);
    else seen.add(it.id);
    if (!DEVOIR_TYPES.includes(it?.type)) errors.push(`${w}: type doit être ${DEVOIR_TYPES.join(' ou ')}`);
    ['filiere', 'niveau', 'matiere'].forEach((k) => { if (!ID_RE.test(it?.[k] || '')) errors.push(`${w}: ${k} invalide`); });
    if (!nonEmpty(it?.title)) errors.push(`${w}: title manquant`);
    if (!DATE_RE.test(it?.date || '')) errors.push(`${w}: date doit être AAAA-MM-JJ`);
    if (it?.demo !== undefined && typeof it.demo !== 'boolean') errors.push(`${w}: demo doit être true ou false`);
    const base = `${it?.filiere}/${it?.niveau}/${it?.matiere}`;
    if (it?.type === 'devoir') {
      if (!Array.isArray(it.chapters) || !it.chapters.length) errors.push(`${w}: chapters (liste des chapitres) manquant`);
      (it.chapters || []).forEach((c) => { if (known.chapters && !known.chapters.has(`${base}/${c}`)) errors.push(`${w}: chapitre d'entraînement inconnu « ${c} »`); });
      if (!(Number.isInteger(it.count) && it.count >= 1 && it.count <= 60)) errors.push(`${w}: count (nombre de questions) doit être un entier entre 1 et 60`);
    }
    if (it?.type === 'devoir-maison') {
      if (!Array.isArray(it.preliminary) || !it.preliminary.length) errors.push(`${w}: preliminary (sous-parties à préparer) manquant`);
      (it.preliminary || []).forEach((ref) => {
        if (!PRELIM_RE.test(ref)) errors.push(`${w}: preliminary « ${ref} » doit être « chapitre/partie#sous-partie »`);
        else if (known.sousParties && !known.sousParties.has(`${base}/${ref}`)) errors.push(`${w}: sous-partie inconnue « ${ref} »`);
      });
      if (it.resource !== undefined && known.resourceIds && !known.resourceIds.has(it.resource)) errors.push(`${w}: resource « ${it.resource} » absente de resources/catalog.json`);
    }
  });
  return errors;
}

/** Devoirs of a level (all levels when niveau is omitted). */
export const visibleDevoirs = (items, niveau) => (items || []).filter((d) => !niveau || d.niveau === niveau);

/** Upcoming first (closest date), then past ones (most recent first). */
export function sortDevoirs(items, today) {
  const up = items.filter((d) => d.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = items.filter((d) => d.date < today).sort((a, b) => b.date.localeCompare(a.date));
  return [...up, ...past];
}

/** Local date "AAAA-MM-JJ". */
export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
