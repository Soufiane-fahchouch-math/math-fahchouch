// Valide les cours (structure + leçons + fiches).
//   Tout le dossier :        node tools/validate-courses.mjs
//   Une seule leçon :        node tools/validate-courses.mjs chemin/vers/lecon.json
// Code de sortie 1 s'il y a une erreur (le déploiement s'arrête).
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCatalog, validateMatiereIndex, validateLesson, validateFiche, validateExamCatalog, validatePaper, paperStats, listMatieres, lessonStats } from '../src/lib/courses.js';

const ROOT = fileURLToPath(new URL('../courses/', import.meta.url));

function readJson(path, errors) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (e) { errors.push(`${path}: JSON illisible (${e.message})`); return null; }
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

/** Validates the whole tree. Returns { errors, warnings, counts }. */
export function validateCoursesTree(root = ROOT) {
  const errors = []; const warnings = [];
  const counts = { matieres: 0, chapters: 0, lessons: 0, paragraphs: 0, exercises: 0, fiches: 0, papers: 0 };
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
        counts.paragraphs += st.paragraphs; counts.exercises += st.exercises;
        errors.push(...validateLesson(lesson, { filiere: filiere.id, niveau: niveau.id, matiere: matiere.id, chapter: ch.id, id: l.id }).map((e) => `${rel}: ${e}`));
        if (lesson.review?.status !== 'approved') warnings.push(`${rel}: brouillon (review.status = draft) — affiché avec la mention « en relecture »`);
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
        errors.push(...validatePaper(paper, { id: e.id, year: e.year }).map((x) => `${rel}: ${x}`));
        if (paper.review?.status !== 'approved') warnings.push(`${rel}: brouillon (review.status = draft) — affiché avec la mention « en relecture »`);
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

if (process.argv[1] && process.argv[1].endsWith('validate-courses.mjs')) {
  const single = process.argv[2];
  let errors; let warnings = []; let counts = null;
  if (single) {
    errors = [];
    const lesson = readJson(single, errors);
    if (lesson) errors.push(...(lesson.schema === 'mcf-fiche/1' ? validateFiche(lesson) : lesson.schema === 'mcf-sujet/1' ? validatePaper(lesson) : validateLesson(lesson)));
  } else {
    ({ errors, warnings, counts } = validateCoursesTree());
  }
  warnings.forEach((w) => console.log(`  ⚠ ${w}`));
  if (errors.length) {
    console.log(`\n✗ ${errors.length} erreur(s) :`);
    errors.forEach((e) => console.log(`  - ${e}`));
    process.exit(1);
  }
  console.log(counts
    ? `✓ Cours valides : ${counts.matieres} matière(s), ${counts.chapters} chapitre(s), ${counts.lessons} leçon(s), ${counts.paragraphs} §, ${counts.exercises} QCM, ${counts.fiches} fiche(s), ${counts.papers} sujet(s) type bac.`
    : '✓ Fichier valide.');
}
