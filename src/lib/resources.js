// ─────────────────────────────────────────────────────────────
// RESOURCES — PDF documents and devoirs maison (pure, tested).
// Data: resources/catalog.json (guide: docs/GUIDE_RESSOURCES.md)
//   type 'pdf'    : a document (fiche, cours, série d'exercices…)
//   type 'devoir' : a devoir maison with a due date, and a correction
//                   shown only from its "availableFrom" date
//   type 'lien'   : an external link (e.g. a video or a Google Drive folder)
// A file is either in the repo (resources/files/…) or a Google Drive / https link.
// ─────────────────────────────────────────────────────────────

export const RESOURCE_TYPES = ['pdf', 'devoir', 'lien'];
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NEW_DAYS = 7;

const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** "2026-12-20" → end of that day, local time (a devoir is due until 23:59). */
export function endOfDay(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}
export function startOfDay(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function checkTarget(t, where, errors) {
  if (!isObj(t)) { errors.push(`${where}: il faut "file" ou "url"`); return; }
  const hasFile = nonEmpty(t.file); const hasUrl = nonEmpty(t.url);
  if (hasFile === hasUrl) errors.push(`${where}: mettre soit "file" soit "url" (un seul)`);
  if (hasFile && !/^files\/[\w./-]+\.pdf$/i.test(t.file)) errors.push(`${where}: file doit être « files/…/nom.pdf » (sans espaces ni accents)`);
  if (hasFile && t.file.includes('..')) errors.push(`${where}: chemin interdit`);
  if (hasUrl && !/^https:\/\//.test(t.url)) errors.push(`${where}: url doit commencer par https://`);
}

/** "locked": true → the Ressources page is closed (padlock + « Bientôt disponible »). */
export const isResourcesLocked = (cat) => cat?.locked === true;
/** What students may see: never an item marked "demo": true. */
export const visibleResources = (cat) => (cat?.items || []).filter((it) => it.demo !== true);

/**
 * The devoir maison shown on a level page in place of the Contrôle card:
 * a non-demo devoir with "featured": true for that niveau (and filière, when set).
 * Newest date wins. Works even while the Ressources page is locked.
 */
export function featuredDevoir(cat, filiere, niveau) {
  return visibleResources(cat)
    .filter((it) => it.featured === true && it.type === 'devoir' && it.niveau === niveau && (!it.filiere || it.filiere === filiere))
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

export function validateResources(cat) {
  const errors = [];
  if (!isObj(cat) || cat.schema !== 'mcf-ressources/1') return ['ressources: schema doit être « mcf-ressources/1 »'];
  if (!Array.isArray(cat.items)) return ['ressources: items doit être une liste'];
  if (cat.locked !== undefined && typeof cat.locked !== 'boolean') errors.push('ressources: locked doit être true ou false');
  const seen = new Set();
  cat.items.forEach((it, i) => {
    const w = `ressource[${i + 1}]${it?.id ? ` (${it.id})` : ''}`;
    if (!nonEmpty(it?.id) || !ID_RE.test(it.id)) errors.push(`${w}: id invalide (minuscules, chiffres, tirets)`);
    else if (seen.has(it.id)) errors.push(`${w}: id en double`);
    else seen.add(it.id);
    if (!RESOURCE_TYPES.includes(it?.type)) errors.push(`${w}: type doit être ${RESOURCE_TYPES.join(', ')}`);
    if (!nonEmpty(it?.title)) errors.push(`${w}: title manquant`);
    if (!nonEmpty(it?.niveau) || !ID_RE.test(it.niveau)) errors.push(`${w}: niveau invalide (ex. 1bac, 2bac, tc)`);
    if (!DATE_RE.test(it?.date || '')) errors.push(`${w}: date doit être AAAA-MM-JJ`);
    checkTarget(it, w, errors);
    if (it?.demo !== undefined && typeof it.demo !== 'boolean') errors.push(`${w}: demo doit être true ou false`);
    if (it?.featured !== undefined && typeof it.featured !== 'boolean') errors.push(`${w}: featured doit être true ou false`);
    if (it?.featured === true && it?.type !== 'devoir') errors.push(`${w}: featured est réservé aux devoirs maison`);
    if (it?.type === 'devoir') {
      if (!DATE_RE.test(it?.dueDate || '')) errors.push(`${w}: dueDate (date de remise) doit être AAAA-MM-JJ`);
      if (it?.correction !== undefined) {
        checkTarget(it.correction, `${w}.correction`, errors);
        if (!DATE_RE.test(it.correction?.availableFrom || '')) errors.push(`${w}.correction: availableFrom doit être AAAA-MM-JJ`);
        else if (DATE_RE.test(it?.dueDate || '') && it.correction.availableFrom <= it.dueDate) errors.push(`${w}.correction: availableFrom doit être APRÈS la date de remise`);
      }
    }
  });
  return errors;
}

/**
 * RULE: a correction file is never committed before its release date.
 *   'too_early' : the file is in the repo but today < availableFrom  → CI error
 *   'missing'   : the date has come and the file is still not there   → warning
 * @param {string} today  "AAAA-MM-JJ" (local date)
 */
export function correctionFileProblem(item, fileExists, today) {
  const c = item?.correction;
  if (!c?.file || !DATE_RE.test(c.availableFrom || '')) return null;
  if (fileExists && today < c.availableFrom) return 'too_early';
  if (!fileExists && today >= c.availableFrom) return 'missing';
  return null;
}

/** Devoir status at time `now`: 'open' (to hand in) or 'closed'; days left. */
export function devoirStatus(item, now = Date.now()) {
  const due = endOfDay(item.dueDate);
  const daysLeft = Math.ceil((due - now) / 86_400_000);
  const correctionOpen = !!item.correction && now >= startOfDay(item.correction.availableFrom);
  return { open: now <= due, daysLeft: Math.max(0, daysLeft), correctionOpen };
}

export function isNew(item, now = Date.now()) {
  return now - startOfDay(item.date) < NEW_DAYS * 86_400_000 && now >= startOfDay(item.date);
}

/** Newest first; open devoirs with the closest due date always on top. */
export function sortResources(items, now = Date.now()) {
  const openDevoir = (it) => it.type === 'devoir' && devoirStatus(it, now).open;
  return items.slice().sort((a, b) => {
    const oa = openDevoir(a); const ob = openDevoir(b);
    if (oa !== ob) return oa ? -1 : 1;
    if (oa && ob) return a.dueDate.localeCompare(b.dueDate);
    return b.date.localeCompare(a.date);
  });
}

export function filterResources(items, { niveau = '', type = '' } = {}) {
  return items.filter((it) => (!niveau || it.niveau === niveau) && (!type || it.type === type));
}
