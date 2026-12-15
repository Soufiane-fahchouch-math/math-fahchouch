// Publie dans courses/ UNIQUEMENT les questions approuvées par le professeur.
//
//   node tools/publish-approved.mjs                     régénère courses/ (questions approuvées seulement)
//   node tools/publish-approved.mjs --list              état de chaque question (approuvée / à relire / modifiée)
//   node tools/publish-approved.mjs --approve p1-1-q1   approuve une question (plusieurs ids possibles), puis régénère
//   node tools/publish-approved.mjs --unapprove p1-1-q1 retire l'approbation, puis régénère
//   node tools/publish-approved.mjs --check             (CI) échoue si courses/ n'est pas exactement la version approuvée
//   node tools/publish-approved.mjs --state             (page de relecture) état en JSON
//
// Les Parties publiées sont celles listées dans courses/<f>/<n>/<m>/index.json.
// Les brouillons (drafts/) ne sont JAMAIS déployés (voir tools/build-site.sh).
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listMatieres } from '../src/lib/courses.js';
import { emptyApproved, validateApproved, publishLesson, lessonItems, itemKey, itemHash, itemState, lessonPathOf, resolveKey } from './approval.mjs';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const COURSES = join(REPO, 'courses');
const DRAFTS = join(REPO, 'drafts');
const APPROVED = join(DRAFTS, 'approved.json');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const toJson = (v) => `${JSON.stringify(v, null, 2)}\n`;
const rel = (root, p) => relative(root, p).split(sep).join('/');
const today = () => new Date().toISOString().slice(0, 10);

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

export function loadApproved(path = APPROVED) {
  return existsSync(path) ? readJson(path) : emptyApproved();
}

/** Les modes de chapitre publies : « entrainement » (questions seules) et « cours »
 *  (blocs de lecon + QCM sous chaque paragraphe). Les blocs passent tels quels,
 *  les questions restent soumises a l'approbation du professeur. */
const MODES_PUBLIES = ['entrainement', 'cours'];

/** Draft lessons (drafts/**, except drafts/legacy/): [{ file, path, lesson }] */
export function draftLessons(drafts = DRAFTS) {
  return walk(drafts)
    .filter((p) => p.endsWith('.json') && !rel(drafts, p).startsWith('legacy/') && rel(drafts, p) !== 'approved.json')
    .map((p) => ({ file: rel(drafts, p), path: lessonPathOf(rel(drafts, p)), lesson: readJson(p) }))
    .filter((d) => d.lesson.schema === 'mcf-lesson/1' && MODES_PUBLIES.includes(d.lesson.mode));
}

/** Parties listed in the courses indexes (= what the site shows): Set of "f/n/m/<file>" */
export function listedFiles(courses = COURSES) {
  const out = new Set();
  const cat = readJson(join(courses, 'catalog.json'));
  for (const { key, matiere } of listMatieres(cat)) {
    const idxPath = join(courses, matiere.index);
    if (!existsSync(idxPath)) continue;
    for (const ch of readJson(idxPath).chapters || []) {
      if (!MODES_PUBLIES.includes(ch.mode)) continue;
      (ch.lessons || []).forEach((l) => out.add(`${key}/${l.file}`));
    }
  }
  return out;
}

/** Les Parties dont le CHAPITRE porte "locked": true. Elles sont listees dans
 *  index.json, mais rien de leur contenu n'est envoye aux eleves : la page de
 *  relecture doit le dire, sinon « dans le site » laisse croire le contraire. */
export function lockedFiles(courses = COURSES) {
  const out = new Set();
  const cat = readJson(join(courses, 'catalog.json'));
  for (const { key, matiere } of listMatieres(cat)) {
    const idxPath = join(courses, matiere.index);
    if (!existsSync(idxPath)) continue;
    for (const ch of readJson(idxPath).chapters || []) {
      if (!MODES_PUBLIES.includes(ch.mode) || ch.locked !== true) continue;
      (ch.lessons || []).forEach((l) => out.add(`${key}/${l.file}`));
    }
  }
  return out;
}

/** What courses/ must contain: [{ file, content, stats }] + errors */
export function buildOutputs({ courses = COURSES, drafts = DRAFTS, approved = loadApproved() } = {}) {
  const errors = validateApproved(approved);
  const byFile = new Map(draftLessons(drafts).map((d) => [d.file, d]));
  const outputs = [];
  for (const file of listedFiles(courses)) {
    const d = byFile.get(file);
    if (!d) { errors.push(`courses/${file} est listé dans index.json mais drafts/${file} n'existe pas`); continue; }
    const { lesson, stats } = publishLesson(d.lesson, d.path, approved);
    outputs.push({ file, content: toJson(lesson), stats });
  }
  const known = new Set(draftLessons(drafts).flatMap((d) => lessonItems(d.lesson).map((it) => itemKey(d.path, it.id))));
  Object.keys(approved.approved || {}).forEach((k) => { if (!known.has(k)) errors.push(`approved.json: « ${k} » n'existe plus dans drafts/ (à retirer avec --unapprove)`); });
  return { outputs, errors };
}

/** Writes courses/ (approved only). Returns the outputs. */
export function publish(opts = {}) {
  const courses = opts.courses || COURSES;
  const { outputs, errors } = buildOutputs(opts);
  if (errors.length) return { outputs, errors };
  for (const o of outputs) {
    const p = join(courses, o.file);
    mkdirSync(dirname(p), { recursive: true });
    if (!existsSync(p) || readFileSync(p, 'utf8') !== o.content) writeFileSync(p, o.content);
  }
  return { outputs, errors };
}

/** CI: courses/ must be exactly the approved version (no draft can slip in). */
export function check(opts = {}) {
  const courses = opts.courses || COURSES;
  const { outputs, errors } = buildOutputs(opts);
  for (const o of outputs) {
    const p = join(courses, o.file);
    if (!existsSync(p)) errors.push(`courses/${o.file} manquant : lancer « node tools/publish-approved.mjs »`);
    else if (readFileSync(p, 'utf8').replace(/\r\n/g, '\n') !== o.content) errors.push(`courses/${o.file} ne correspond pas aux questions approuvées (brouillon publié ou fichier modifié à la main) : lancer « node tools/publish-approved.mjs »`);
  }
  return errors;
}

export function state(opts = {}) {
  const approved = opts.approved || loadApproved();
  const listed = listedFiles(opts.courses || COURSES);
  const locked = lockedFiles(opts.courses || COURSES);
  return {
    files: draftLessons(opts.drafts || DRAFTS).map((d) => ({
      file: d.file, path: d.path, inSite: listed.has(d.file), locked: locked.has(d.file), title: d.lesson.title,
      items: Object.fromEntries(lessonItems(d.lesson).map((it) => [it.id, itemState(approved, itemKey(d.path, it.id), it.item)])),
    })),
  };
}

function setApproval(ids, approve) {
  const approved = loadApproved();
  const drafts = draftLessons();
  const items = new Map(drafts.flatMap((d) => lessonItems(d.lesson).map((it) => [itemKey(d.path, it.id), it.item])));
  const keys = [...items.keys(), ...Object.keys(approved.approved)];
  for (const id of ids) {
    const key = resolveKey(id, [...new Set(keys)]);
    if (approve) approved.approved[key] = { hash: itemHash(items.get(key)), at: today() };
    else delete approved.approved[key];
    console.log(`${approve ? '✓ approuvée' : '↺ remise à relire'} : ${key}`);
  }
  approved.approved = Object.fromEntries(Object.entries(approved.approved).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(APPROVED, toJson(approved));
}

function main(argv) {
  const [cmd, ...ids] = argv;
  if (cmd === '--state') { process.stdout.write(JSON.stringify(state())); return 0; }
  if (cmd === '--check') {
    const errors = check();
    if (errors.length) { console.error('✗ Questions publiées non conformes :'); errors.forEach((e) => console.error(`  - ${e}`)); return 1; }
    console.log('✓ courses/ ne contient que des questions approuvées par le professeur.');
    return 0;
  }
  if (cmd === '--list') {
    for (const f of state().files) {
      console.log(`\n${f.file}${f.inSite ? '' : '   (pas encore dans le site)'}`);
      for (const [id, st] of Object.entries(f.items)) console.log(`  ${st === 'approved' ? '✓' : st === 'stale' ? '⚠ modifiée depuis l\'approbation —' : '·'} ${id}${st === 'draft' ? ' (à relire)' : ''}`);
    }
    return 0;
  }
  if (cmd === '--approve' || cmd === '--unapprove') {
    if (!ids.length) { console.error('Donner au moins un id de question, ex. p1-1-q1'); return 1; }
    try { setApproval(ids, cmd === '--approve'); } catch (e) { console.error(`✗ ${e.message}`); return 1; }
  } else if (cmd) { console.error(`Option inconnue « ${cmd} »`); return 1; }
  const { outputs, errors } = publish();
  if (errors.length) { console.error('✗ Rien publié :'); errors.forEach((e) => console.error(`  - ${e}`)); return 1; }
  for (const o of outputs) {
    console.log(`courses/${o.file} : ${o.stats.approved} question(s) publiée(s), ${o.stats.draft} à relire${o.stats.stale.length ? `, ${o.stats.stale.length} modifiée(s) depuis l'approbation (${o.stats.stale.join(', ')})` : ''}`);
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
