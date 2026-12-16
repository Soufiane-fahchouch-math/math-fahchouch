// Valide les cours (structure + leçons + fiches).
//   Tout le dossier :        node tools/validate-courses.mjs
//   Une seule leçon :        node tools/validate-courses.mjs chemin/vers/lecon.json
// Code de sortie 1 s'il y a une erreur (le déploiement s'arrête).
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCatalog, validateMatiereIndex, validateLesson, validateFiche, validateExamCatalog, validatePaper, paperStats, listMatieres, lessonStats, isLocked } from '../src/lib/courses.js';
import { validateResources, correctionFileProblem } from '../src/lib/resources.js';
import { validateDevoirs, todayStr } from '../src/lib/devoirs.js';
import { indexProgramme, validateProgramme } from '../src/lib/programme.js';

const ROOT = fileURLToPath(new URL('../courses/', import.meta.url));
const PROGRAMME_DIR = fileURLToPath(new URL('../sources-private/programme/', import.meta.url));

/**
 * Official programmes (sources-private/programme/*.json — PRIVATE, absent in CI: then only format + niveau are checked, schema mcf-programme/1), keyed "filiere/matiere".
 * Returns { byKey: Map<key, Map<capaciteId, info>>, errors }.
 */
export function loadProgrammes(dir = PROGRAMME_DIR) {
  const byKey = new Map(); const errors = [];
  if (!existsSync(dir)) return { byKey, errors };
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const prog = readJson(join(dir, f), errors);
    if (!prog) continue;
    errors.push(...validateProgramme(prog).map((e) => `sources-private/programme/${f}: ${e}`));
    byKey.set(`${prog.filiere}/${prog.matiere}`, indexProgramme(prog));
  }
  return { byKey, errors };
}
const progFor = (byKey, filiere, matiere) => ({ capacites: byKey.get(`${filiere}/${matiere}`) ?? null });

function readJson(path, errors) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (e) { errors.push(`${path}: JSON illisible (${e.message})`); return null; }
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

/** Validates the whole tree. Returns { errors, warnings, counts }. */
export function validateCoursesTree(root = ROOT, programmeDir = PROGRAMME_DIR) {
  const errors = []; const warnings = [];
  const programmes = loadProgrammes(programmeDir);
  errors.push(...programmes.errors);
  const counts = { matieres: 0, chapters: 0, lessons: 0, paragraphs: 0, exercises: 0, problems: 0, fiches: 0, papers: 0 };
  const referenced = new Set([join(root, 'catalog.json')]);
  const catalog = readJson(join(root, 'catalog.json'), errors);
  if (!catalog) return { errors, warnings, counts };
  errors.push(...validateCatalog(catalog).map((e) => `catalog.json: ${e}`));

  for (const { filiere, niveau, matiere } of listMatieres(catalog)) {
    const idxPath = join(root, matiere.index);
    referenced.add(idxPath);
    if (!existsSync(idxPath)) { errors.push(`${matiere.index}: fichier manquant`); continue; }
    const idx = readJson(idxPath, errors);
    if (!idx) continue;
    counts.matieres += 1;
    errors.push(...validateMatiereIndex(idx, { filiere: filiere.id, niveau: niveau.id, matiere: matiere.id }).map((e) => `${matiere.index}: ${e}`));
    const base = join(root, filiere.id, niveau.id, matiere.id);
    for (const ch of idx.chapters || []) {
      counts.chapters += 1;
      for (const l of ch.lessons || []) {
        const p = join(base, l.file || '');
        referenced.add(p);
        const rel = relative(root, p).split(sep).join('/');
        if (!existsSync(p)) { errors.push(`${rel}: fichier de leçon manquant`); continue; }
        const lesson = readJson(p, errors);
        if (!lesson) continue;
        counts.lessons += 1;
        const st = lessonStats(lesson);
        counts.paragraphs += st.paragraphs; counts.exercises += st.exercises; counts.problems += st.problems || 0;
        errors.push(...validateLesson(lesson, { filiere: filiere.id, niveau: niveau.id, matiere: matiere.id, chapter: ch.id, id: l.id, mode: ch.mode ?? 'cours', published: true }, progFor(programmes.byKey, filiere.id, matiere.id)).map((e) => `${rel}: ${e}`));
      }
      if (ch.fiche) {
        const fp = join(base, ch.fiche);
        referenced.add(fp);
        const rel = relative(root, fp).split(sep).join('/');
        if (!existsSync(fp)) { errors.push(`${rel}: fiche manquante`); continue; }
        const fiche = readJson(fp, errors);
        if (fiche) { counts.fiches += 1; errors.push(...validateFiche(fiche, { filiere: filiere.id, niveau: niveau.id, matiere: matiere.id, chapter: ch.id }).map((e) => `${rel}: ${e}`)); }
      }
    }
  }
  // Series d'exercices: the PDFs must exist and point at a real chapter.
  for (const fil of catalog.filieres || []) for (const niv of fil.niveaux || []) {
    const items = niv.series?.items;
    if (!Array.isArray(items)) continue;
    const chapterIds = new Set((niv.matieres || []).flatMap((m) => {
      const p = join(root, m.index || '');
      return existsSync(p) ? (readJson(p, errors)?.chapters || []).map((c) => c.id) : [];
    }));
    for (const it of items) {
      if (it.chapter && !chapterIds.has(it.chapter)) errors.push(`catalog.json: série ${it.id}: chapitre inconnu « ${it.chapter} »`);
      for (const file of [it.file, it.correction]) if (file && !existsSync(join(root, file))) errors.push(`courses/${file}: fichier PDF manquant (série ${it.id})`);
    }
  }
  // National exams catalogue (structure only; publishing rules enforced)
  const examCat = join(root, 'examens', 'catalog.json');
  if (existsSync(examCat)) {
    const ec = readJson(examCat, errors);
    if (ec) {
      errors.push(...validateExamCatalog(ec).map((e) => `examens/catalog.json: ${e}`));
      for (const e of ec.exams || []) {
        if (!e.file) continue;
        const pp = join(root, 'examens', e.file);
        const rel = `examens/${e.file}`;
        if (!existsSync(pp)) { errors.push(`${rel}: fichier du sujet manquant`); continue; }
        const paper = readJson(pp, errors);
        if (!paper) continue;
        counts.papers += 1;
        counts.exercises += paperStats(paper).questions;
        errors.push(...validatePaper(paper, { id: e.id, year: e.year }, progFor(programmes.byKey, paper.filiere, paper.matiere)).map((x) => `${rel}: ${x}`));
        if (e.published === true && paper.review?.status !== 'approved') errors.push(`${rel}: sujet publié mais brouillon — un brouillon n'est jamais publié aux élèves (review.status doit être approved)`);
      }
    }
  }
  // Files present but not listed anywhere (forgotten in index.json?)
  for (const f of walk(root)) {
    if (!f.endsWith('.json') || referenced.has(f) || f.includes(`${sep}schema${sep}`) || f.includes(`${sep}examens${sep}`)) continue; // examens: checked through its catalog
    warnings.push(`${relative(root, f).split(sep).join('/')}: fichier non référencé dans un index.json`);
  }
  return { errors, warnings, counts };
}

const RES_ROOT = fileURLToPath(new URL('../resources/', import.meta.url));

/** resources/catalog.json: rules + every PDF it names must exist (a correction: only from its date, never before). */
export function validateResourcesTree(root = RES_ROOT, today = todayStr()) {
  const errors = []; const warnings = [];
  const catPath = join(root, 'catalog.json');
  if (!existsSync(catPath)) return { errors, warnings, count: 0 };
  const cat = readJson(catPath, errors);
  if (!cat) return { errors, warnings, count: 0 };
  errors.push(...validateResources(cat).map((e) => `resources/catalog.json: ${e}`));
  const listed = new Set();
  for (const it of cat.items || []) {
    if (it.correction?.file) {
      const p = join(root, it.correction.file);
      listed.add(p);
      const problem = correctionFileProblem(it, existsSync(p), today);
      if (problem === 'too_early') errors.push(`resources/${it.correction.file}: correction présente AVANT sa date (${it.correction.availableFrom}). Retirez-la du dépôt et ajoutez-la ce jour-là.`);
      if (problem === 'missing') warnings.push(`resources/${it.correction.file}: la date de la correction est passée, mais le fichier n'est pas encore ajouté (${it.id})`);
    }
    for (const target of [it].filter(Boolean)) {
      if (!target.file) continue;
      listed.add(join(root, target.file));
      if (!existsSync(join(root, target.file))) errors.push(`resources/${target.file}: fichier PDF manquant (${it.id})`);
      else if (statSync(join(root, target.file)).size > 20 * 1024 * 1024) warnings.push(`resources/${target.file}: plus de 20 Mo — mieux vaut un lien Google Drive`);
    }
  }
  if (existsSync(join(root, 'files'))) {
    for (const f of walk(join(root, 'files'))) if (!listed.has(f)) warnings.push(`resources/${relative(root, f).split(sep).join('/')}: fichier non listé dans catalog.json`);
  }
  return { errors, warnings, count: (cat.items || []).length };
}

const DRAFTS_ROOT = fileURLToPath(new URL('../drafts/', import.meta.url));

/**
 * drafts/ (NEVER deployed): every practice lesson with full rules (≥ 1 QCM per
 * Sous-partie, capacités, origin/review), and courses/ must be EXACTLY the
 * approved version of it (tools/publish-approved.mjs --check): no draft slips in.
 */
export async function validateDraftsTree(root = DRAFTS_ROOT, programmeDir = PROGRAMME_DIR) {
  const errors = []; const warnings = [];
  const { draftLessons, check, loadApproved } = await import('./publish-approved.mjs');
  const programmes = loadProgrammes(programmeDir);
  let drafts = [];
  try { drafts = draftLessons(root); } catch (e) { return { errors: [`drafts/: ${e.message}`], warnings, counts: { lessons: 0, items: 0, approved: 0 } }; }
  const counts = { lessons: drafts.length, items: 0, approved: 0 };
  for (const d of drafts) {
    const [f, n, m, c] = d.file.split('/');
    const l = d.lesson;
    errors.push(...validateLesson(l, { filiere: f, niveau: n, matiere: m, chapter: c, id: d.file.split('/').pop().replace(/\.json$/, ''),
      // le brouillon porte lui-meme son mode : « entrainement » (questions seules)
      // ou « cours » (blocs de lecon + QCM sous chaque paragraphe)
      mode: l.mode ?? 'entrainement' }, progFor(programmes.byKey, f, m)).map((e) => `drafts/${d.file}: ${e}`));
    const st = lessonStats(l); counts.items += st.exercises + (st.problems || 0);
  }
  counts.approved = Object.keys(loadApproved(join(root, 'approved.json')).approved || {}).length;
  errors.push(...check({ drafts: root, approved: loadApproved(join(root, 'approved.json')) }));
  return { errors, warnings, counts };
}

const DEV_ROOT = fileURLToPath(new URL('../devoirs/', import.meta.url));

/** devoirs/catalog.json: chapters, sous-parties and resources it points to must exist. */
export function validateDevoirsTree(root = DEV_ROOT, coursesRoot = ROOT, resRoot = RES_ROOT) {
  const errors = []; const warnings = [];
  const catPath = join(root, 'catalog.json');
  if (!existsSync(catPath)) return { errors, warnings, count: 0 };
  const cat = readJson(catPath, errors);
  if (!cat) return { errors, warnings, count: 0 };
  const chapters = new Set(); const sousParties = new Set();
  const catalog = readJson(join(coursesRoot, 'catalog.json'), errors);
  for (const { filiere, niveau, matiere } of catalog ? listMatieres(catalog) : []) {
    const idxPath = join(coursesRoot, matiere.index);
    if (!existsSync(idxPath)) continue;
    const idx = readJson(idxPath, errors);
    const base = `${filiere.id}/${niveau.id}/${matiere.id}`;
    for (const ch of idx?.chapters || []) {
      if (ch.mode !== 'entrainement') continue;
      // A locked chapter is closed to students, so a devoir must never point at it.
      if (isLocked(ch)) continue;
      chapters.add(`${base}/${ch.id}`);
      for (const l of ch.lessons || []) {
        const p = join(coursesRoot, filiere.id, niveau.id, matiere.id, l.file || '');
        const lesson = existsSync(p) ? readJson(p, errors) : null;
        (lesson?.paragraphs || []).forEach((para) => sousParties.add(`${base}/${ch.id}/${l.id}#${para.id}`));
      }
    }
  }
  const res = existsSync(join(resRoot, 'catalog.json')) ? readJson(join(resRoot, 'catalog.json'), errors) : null;
  const resourceIds = new Set((res?.items || []).map((x) => x.id));
  errors.push(...validateDevoirs(cat, { chapters, sousParties, resourceIds }).map((e) => `devoirs/catalog.json: ${e}`));
  return { errors, warnings, count: (cat.items || []).length };
}

if (process.argv[1] && process.argv[1].endsWith('validate-courses.mjs')) {
  const single = process.argv[2];
  let errors; let warnings = []; let counts = null;
  if (single) {
    errors = [];
    const lesson = readJson(single, errors);
    const { byKey } = loadProgrammes();
    const prog = lesson ? progFor(byKey, lesson.filiere, lesson.matiere) : {};
    if (lesson) errors.push(...(lesson.schema === 'mcf-fiche/1' ? validateFiche(lesson) : lesson.schema === 'mcf-sujet/1' ? validatePaper(lesson, {}, prog) : validateLesson(lesson, {}, prog)));
  } else {
    ({ errors, warnings, counts } = validateCoursesTree());
    const r = validateResourcesTree();
    errors.push(...r.errors); warnings.push(...r.warnings); counts.resources = r.count;
    const d = validateDevoirsTree();
    errors.push(...d.errors); warnings.push(...d.warnings); counts.devoirs = d.count;
    const dr = await validateDraftsTree();
    errors.push(...dr.errors); warnings.push(...dr.warnings); counts.drafts = dr.counts;
  }
  warnings.forEach((w) => console.log(`  ⚠ ${w}`));
  if (errors.length) {
    console.log(`\n✗ ${errors.length} erreur(s) :`);
    errors.forEach((e) => console.log(`  - ${e}`));
    process.exit(1);
  }
  console.log(counts
    ? `✓ Cours valides : ${counts.matieres} matière(s), ${counts.chapters} chapitre(s), ${counts.lessons} leçon(s), ${counts.paragraphs} §, ${counts.exercises} QCM, ${counts.problems} exercice(s) de méthode, ${counts.fiches} fiche(s), ${counts.papers} sujet(s) type bac, ${counts.resources} ressource(s), ${counts.devoirs} devoir(s).
✓ Brouillons (drafts/, jamais publiés) : ${counts.drafts.lessons} partie(s), ${counts.drafts.items} question(s), ${counts.drafts.approved} approuvée(s) par le professeur.`
    : '✓ Fichier valide.');
}
