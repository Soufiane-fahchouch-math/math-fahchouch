// ─────────────────────────────────────────────────────────────
// OFFICIAL PROGRAMME (pure, tested) — capacités attendues.
//
// The ministry Tawjihat live as data in sources-private/programme/*.json
// (schema mcf-programme/1). Every lesson exercise, bac-style question,
// exam question and practice item names the capacités it targets in a
// `capacites` list of ids such as "2bac.integrale.c3".
// These helpers check those ids. They never read files themselves:
// callers pass the parsed programme (Node validator, tests).
// ─────────────────────────────────────────────────────────────

/** "<niveau>.<chapitre>.c<n>", e.g. 1bac.suites.c4 */
export const CAPACITE_ID_RE = /^[a-z0-9]+\.[a-z0-9]+(?:-[a-z0-9]+)*\.c[1-9][0-9]*$/;

/** Niveau part of a capacité id ("2bac.integrale.c3" → "2bac"). */
export const capaciteNiveau = (id) => String(id).split('.')[0];

/**
 * Index of every capacité of one programme file.
 * @returns {Map<string, {niveau:string, chapitre:string, titre:string, texte:string}>}
 */
export function indexProgramme(programme) {
  const index = new Map();
  for (const [niveau, n] of Object.entries(programme?.niveaux || {})) {
    for (const ch of n.chapitres || []) {
      for (const c of ch.capacites || []) index.set(c.id, { niveau, chapitre: ch.id, titre: ch.titre, texte: c.texte });
    }
  }
  return index;
}

/** Structural checks of a programme file (ids unique, well formed, prefixed by their niveau). */
export function validateProgramme(programme) {
  const errors = [];
  if (programme?.schema !== 'mcf-programme/1') return ['programme: schema doit être « mcf-programme/1 »'];
  if (!programme.filiere || !programme.matiere) errors.push('programme: filiere et matiere obligatoires');
  const seen = new Set();
  for (const [niveau, n] of Object.entries(programme.niveaux || {})) {
    for (const ch of n.chapitres || []) {
      if (!Array.isArray(ch.capacites) || !ch.capacites.length) errors.push(`${niveau}/${ch.id}: aucune capacité`);
      for (const c of ch.capacites || []) {
        if (!CAPACITE_ID_RE.test(c.id || '')) errors.push(`${niveau}/${ch.id}: id de capacité invalide « ${c.id} »`);
        else if (capaciteNiveau(c.id) !== niveau) errors.push(`${c.id}: doit commencer par « ${niveau}. »`);
        if (seen.has(c.id)) errors.push(`${c.id}: id en double`);
        seen.add(c.id);
        if (!String(c.texte || '').trim()) errors.push(`${c.id}: texte vide`);
      }
    }
  }
  return errors;
}

/**
 * Checks one `capacites` list.
 * @param {unknown} list
 * @param {{where:string, required?:boolean, index?:Map|null, niveau?:string}} opts
 *   index  — known capacités (if null, only the format is checked);
 *   niveau — the content's niveau: a 1BAC lesson cannot target a 2BAC capacité.
 * @returns {string[]} French error messages
 */
export function checkCapacites(list, { where, required = false, index = null, niveau } = {}) {
  if (list === undefined || list === null) return required ? [`${where}: capacites manquantes (ids du programme officiel, sources-private/programme/)`] : [];
  if (!Array.isArray(list)) return [`${where}: capacites doit être une liste d'ids`];
  if (required && !list.length) return [`${where}: capacites vide (au moins une capacité du programme)`];
  const errors = [];
  if (new Set(list).size !== list.length) errors.push(`${where}: capacité en double`);
  for (const id of list) {
    if (!CAPACITE_ID_RE.test(String(id))) { errors.push(`${where}: id de capacité invalide « ${id} »`); continue; }
    if (niveau && capaciteNiveau(id) !== niveau) errors.push(`${where}: « ${id} » n'est pas du niveau ${niveau}`);
    else if (index && !index.has(id)) errors.push(`${where}: capacité inconnue « ${id} » (absente du programme)`);
  }
  return errors;
}
