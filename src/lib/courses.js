// ─────────────────────────────────────────────────────────────
// COURSES — data model and validation (pure, tested).
//
// Structure (all JSON files in courses/, see docs/GUIDE_COURS.md):
//   courses/catalog.json                      Filière → Niveau → Matière
//   courses/<f>/<n>/<m>/index.json            Chapitres → Leçons
//   courses/<f>/<n>/<m>/<chapitre>/<leçon>.json   one lesson:
//        Paragraphes (§) → blocs de cours + exercices QCM (6 choix)
//   courses/<f>/<n>/<m>/<chapitre>/fiche.json (optional chapter summary)
// Adding a subject / level / lesson = adding JSON files. No code change.
// ─────────────────────────────────────────────────────────────
import { mathIsBalanced } from './questionImport.js';
import { checkCapacites } from './programme.js';

export const SCHEMAS = Object.freeze({
  catalog: 'mcf-catalog/1',
  matiere: 'mcf-matiere/1',
  lesson: 'mcf-lesson/1',
  fiche: 'mcf-fiche/1',
  paper: 'mcf-sujet/1',
});
export const BLOCK_TYPES = ['text', 'box', 'list', 'figure'];
export const BOX_VARIANTS = ['definition', 'theorem', 'property', 'method', 'example', 'remark', 'warning'];
export const DIFFICULTIES = ['easy', 'medium', 'hard'];
export const OPTIONS_PER_EXERCISE = 6;
/** Chapter modes: 'cours' = paragraphs show course blocks; 'entrainement' = practice only
 *  (lesson = Partie, paragraph = Sous-partie, course blocks optional and never shown). */
export const CHAPTER_MODES = ['cours', 'entrainement'];
/** Where a question comes from. Every question must be NEW (never copied from a PDF):
 *  'new' = written for the site (draft until the teacher approves), 'prof' = written by the teacher himself. */
export const ORIGINS = ['new', 'prof'];
const REVIEW = ['draft', 'approved'];
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANGS = ['fr', 'en', 'ar'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';

/** Translated label {fr, en…}: at least French. */
function checkLabel(label, where, errors) {
  if (!isObj(label) || !nonEmpty(label.fr)) errors.push(`${where}: label.fr manquant`);
}
function checkMath(text, where, errors) {
  if (nonEmpty(text) && !mathIsBalanced(text)) errors.push(`${where}: formule LaTeX non fermée (un « $ » manque)`);
}
function checkSvg(svg, where, errors) {
  if (!nonEmpty(svg)) { errors.push(`${where}: svg manquant`); return; }
  if (!/^\s*<svg[\s>]/i.test(svg)) errors.push(`${where}: la figure doit commencer par <svg`);
  if (/<script|on\w+\s*=|javascript:|<foreignObject/i.test(svg)) errors.push(`${where}: SVG interdit (script ou événement)`);
}
function checkIdUnique(id, seen, where, errors) {
  if (!nonEmpty(id) || !ID_RE.test(id)) errors.push(`${where}: id invalide « ${id} » (minuscules, chiffres, tirets)`);
  else if (seen.has(id)) errors.push(`${where}: id en double « ${id} »`);
  else seen.add(id);
}

// ── catalog ─────────────────────────────────────────────────
export function validateCatalog(cat) {
  const errors = [];
  if (!isObj(cat) || cat.schema !== SCHEMAS.catalog) return [`catalog: schema doit être « ${SCHEMAS.catalog} »`];
  if (!Array.isArray(cat.filieres) || !cat.filieres.length) errors.push('catalog: aucune filière');
  const seenF = new Set();
  (cat.filieres || []).forEach((f, i) => {
    const wf = `filière[${i}]`;
    checkIdUnique(f.id, seenF, wf, errors);
    checkLabel(f.label, wf, errors);
    const seenN = new Set();
    (f.niveaux || []).forEach((n, j) => {
      const wn = `${wf}.niveau[${j}]`;
      checkIdUnique(n.id, seenN, wn, errors);
      checkLabel(n.label, wn, errors);
      checkLocked(n, wn, errors);
      if (n.controleLocked !== undefined && typeof n.controleLocked !== 'boolean') errors.push(`${wn}: controleLocked doit être true ou false`);
      checkSeries(n.series, `${wn}.series`, errors);
      // Il n'y a plus de semestre dans le site : un niveau liste tous ses chapitres.
      if (n.semestres !== undefined) errors.push(`${wn}: semestres n'existe plus (le niveau liste directement ses chapitres)`);
      const seenM = new Set();
      (n.matieres || []).forEach((m, k) => {
        const wm = `${wn}.matière[${k}]`;
        checkIdUnique(m.id, seenM, wm, errors);
        checkLabel(m.label, wm, errors);
        const expected = `${f.id}/${n.id}/${m.id}/index.json`;
        if (m.index !== expected) errors.push(`${wm}: index doit être « ${expected} »`);
      });
    });
  });
  return errors;
}

/** "series" of a level: { locked?, items?: [{ id, chapter, title, file, correction? }] }, PDF paths relative to courses/. */
function checkSeries(s, where, errors) {
  if (s === undefined) return;
  if (!isObj(s)) { errors.push(`${where}: doit être un objet`); return; }
  checkLocked(s, where, errors);
  if (s.items === undefined) return;
  if (!Array.isArray(s.items)) { errors.push(`${where}: items doit être une liste`); return; }
  const seen = new Set();
  const isPdf = (x) => typeof x === 'string' && /^[a-z0-9_-]+(\/[a-z0-9_-]+)*\.pdf$/i.test(x);
  s.items.forEach((it, i) => {
    const w = `${where}.items[${i}]`;
    checkIdUnique(it?.id, seen, w, errors);
    checkLabel(it?.title, w, errors);
    if (!nonEmpty(it?.chapter)) errors.push(`${w}: chapter manquant (id du chapitre)`);
    if (!isPdf(it?.file)) errors.push(`${w}: file doit être un PDF, chemin relatif à courses/`);
    if (it?.correction !== undefined && !isPdf(it.correction)) errors.push(`${w}: correction doit être un PDF, chemin relatif à courses/`);
  });
}

function checkLocked(x, where, errors) {
  if (x?.locked !== undefined && typeof x.locked !== 'boolean') errors.push(`${where}: locked doit être true ou false`);
}

// ── student view: approved questions only ───────────────────
export const isApproved = (item) => item?.review?.status === 'approved';
/** Second safety net on the student site: drops any question that is not approved. */
export function approvedOnly(lesson) {
  return {
    ...lesson,
    paragraphs: (lesson.paragraphs || []).map((p) => ({
      ...p,
      exercises: (p.exercises || []).filter(isApproved),
      ...(p.problems !== undefined ? { problems: p.problems.filter(isApproved) } : {}),
    })),
  };
}
/** Number of questions (QCM + proof exercises) a Sous-partie offers to students. */
export const paraCount = (p) => (p.exercises || []).length + (p.problems || []).length;

// ── locks (data, not code) ──────────────────────────────────
/** A level or a chapter with "locked": true is shown with a padlock and « Bientôt disponible », and cannot be opened. */
export const isLocked = (x) => x?.locked === true;
/** A level with "controleLocked": true keeps its Contrôle card closed (padlock + « Bientôt disponible »). */
export const isControleLocked = (niveau) => niveau?.controleLocked === true;
/** Every practice chapter of a matière, in chapter order. The site has no semester:
 *  the "semestre" field stays in index.json as information, it decides nothing here. */
export const chaptersOfNiveau = (idx) => (idx?.chapters || [])
  .filter((c) => c.mode === 'entrainement')
  .sort((a, b) => a.number - b.number);

/** Flat list of matières with their path, e.g. for the courses home. */
export function listMatieres(cat) {
  return (cat.filieres || []).flatMap((f) => (f.niveaux || []).flatMap((n) => (n.matieres || []).map((m) => ({
    filiere: f, niveau: n, matiere: m, key: `${f.id}/${n.id}/${m.id}`,
  }))));
}

// ── level page: the three choices ───────────────────────────
/** Series a student can open: none while the section is locked. */
export const seriesItems = (niveau) => (isLocked(niveau?.series) ? [] : niveau?.series?.items ?? []);

/**
 * Entraînement de cours · Séries d'exercices · Devoir, always in this order.
 * A choice with nothing to show is locked and has NO address.
 */
export function levelChoices({ f, n, niv, openChapters, devoirs }) {
  const base = `#/niveau/${f}/${n}`;
  return [
    ['cours', openChapters, `${base}/entrainement`, 'level.trainTitle', 'level.trainText'],
    ['series', seriesItems(niv).length, `${base}/series`, 'level.seriesTitle', 'level.seriesText'],
    ['devoir', devoirs, `${base}/devoir`, 'level.devoirTitle', 'level.devoirText'],
  ].map(([id, count, href, titleKey, textKey]) => ({ id, locked: !count, href: count ? href : null, titleKey, textKey }));
}

// ── matière index ───────────────────────────────────────────
const ID_RE_SEM = /^[a-z0-9-]+$/;
export function validateMatiereIndex(idx, { filiere, niveau, matiere } = {}) {
  const errors = [];
  if (!isObj(idx) || idx.schema !== SCHEMAS.matiere) return [`index: schema doit être « ${SCHEMAS.matiere} »`];
  if (filiere && idx.filiere !== filiere) errors.push(`index: filiere « ${idx.filiere} » ≠ dossier « ${filiere} »`);
  if (niveau && idx.niveau !== niveau) errors.push(`index: niveau « ${idx.niveau} » ≠ dossier « ${niveau} »`);
  if (matiere && idx.matiere !== matiere) errors.push(`index: matiere « ${idx.matiere} » ≠ dossier « ${matiere} »`);
  if (!Array.isArray(idx.chapters)) errors.push('index: chapters doit être une liste');
  const seenC = new Set();
  (idx.chapters || []).forEach((c, i) => {
    const wc = `chapitre[${i}]`;
    checkIdUnique(c.id, seenC, wc, errors);
    checkLabel(c.title, `${wc}.title`, errors);
    checkLocked(c, wc, errors);
    if (!Number.isInteger(c.number)) errors.push(`${wc}: number entier manquant`);
    if (c.mode !== undefined && !CHAPTER_MODES.includes(c.mode)) errors.push(`${wc}: mode doit être ${CHAPTER_MODES.join(' ou ')}`);
    // « semestre » reste une information du chapitre (pour toi, et pour un futur regroupement) :
    // le site ne s'en sert plus pour ranger les chapitres, mais il doit rester juste.
    if (c.semestre !== undefined && !ID_RE_SEM.test(String(c.semestre))) errors.push(`${wc}: semestre invalide (ex. « s1 »)`);
    if (c.mode === 'entrainement' && c.semestre === undefined) errors.push(`${wc}: semestre manquant (ex. « s1 ») pour un chapitre d'entraînement`);
    const seenL = new Set();
    (c.lessons || []).forEach((l, j) => {
      const wl = `${wc}.leçon[${j}]`;
      checkIdUnique(l.id, seenL, wl, errors);
      checkLabel(l.title, `${wl}.title`, errors);
      if (l.file !== `${c.id}/${l.id}.json`) errors.push(`${wl}: file doit être « ${c.id}/${l.id}.json »`);
    });
    if (c.fiche !== undefined && c.fiche !== `${c.id}/fiche.json`) errors.push(`${wc}: fiche doit être « ${c.id}/fiche.json »`);
  });
  return errors;
}

// ── lesson ──────────────────────────────────────────────────
/**
 * @param {{capacites?:Map|null, niveau?:string}} prog — programme index of the
 *   content's filière/matière (null = no programme known: format check only).
 *   Every QCM must name the capacités it targets (`capacites`).
 */
export function validateExercise(ex, where, prog = {}) {
  const errors = [];
  if (!isObj(ex)) return [`${where}: exercice illisible`];
  errors.push(...checkCapacites(ex.capacites, { where, required: true, index: prog.capacites, niveau: prog.niveau }));
  if (!DIFFICULTIES.includes(ex.difficulty)) errors.push(`${where}: difficulty doit être easy, medium ou hard`);
  if (!nonEmpty(ex.question)) errors.push(`${where}: question manquante`);
  checkMath(ex.question, `${where}.question`, errors);
  const opts = Array.isArray(ex.options) ? ex.options : [];
  if (opts.length !== OPTIONS_PER_EXERCISE) errors.push(`${where}: il faut exactement ${OPTIONS_PER_EXERCISE} choix (trouvé ${opts.length})`);
  const ids = opts.map((o) => o?.id);
  if (new Set(ids).size !== ids.length) errors.push(`${where}: deux choix ont le même id`);
  opts.forEach((o, i) => {
    if (!nonEmpty(o?.text)) errors.push(`${where}.choix[${i}]: texte vide`);
    checkMath(o?.text, `${where}.choix[${i}]`, errors);
  });
  const texts = opts.map((o) => String(o?.text || '').replace(/\s+/g, ''));
  if (new Set(texts).size !== texts.length) errors.push(`${where}: deux choix ont le même texte`);
  if (!ids.includes(ex.answer)) errors.push(`${where}: answer « ${ex.answer} » n'est pas parmi les choix`);
  if (!nonEmpty(ex.hint)) errors.push(`${where}: hint (indice) manquant`);
  checkMath(ex.hint, `${where}.hint`, errors);
  if (!Array.isArray(ex.correction) || !ex.correction.length || !ex.correction.every(nonEmpty)) errors.push(`${where}: correction détaillée manquante (liste d'étapes)`);
  (ex.correction || []).forEach((s, i) => checkMath(s, `${where}.correction[${i}]`, errors));
  if (ex.misconceptions !== undefined) {
    if (!isObj(ex.misconceptions)) errors.push(`${where}: misconceptions doit être un objet`);
    else Object.keys(ex.misconceptions).forEach((k) => {
      if (k === ex.answer) errors.push(`${where}: « erreur type » sur la bonne réponse`);
      if (!ids.includes(k)) errors.push(`${where}: erreur type sur un choix inexistant « ${k} »`);
    });
  }
  if (ex.figure !== undefined && ex.figure !== null) checkSvg(ex.figure?.svg ?? ex.figure, `${where}.figure`, errors);
  checkOriginReview(ex, where, errors, prog.practice);
  return errors;
}

/** origin (required in practice chapters) + optional per-item review status. */
function checkOriginReview(item, where, errors, required) {
  if (item.origin === undefined) { if (required) errors.push(`${where}: origin manquant (« new » ou « prof » ; jamais une question copiée d'un PDF)`); }
  else if (!ORIGINS.includes(item.origin)) errors.push(`${where}: origin doit être ${ORIGINS.join(' ou ')} (les questions copiées d'un PDF sont refusées)`);
  if (item.review !== undefined && !REVIEW.includes(item.review?.status)) errors.push(`${where}: review.status doit être draft ou approved`);
}

/**
 * Proof exercise ("exercice de méthode") under a Sous-partie: statement,
 * method steps (shown on request) and detailed correction (shown on request).
 */
export function validateProblem(pb, where, prog = {}) {
  const errors = [];
  if (!isObj(pb)) return [`${where}: exercice illisible`];
  errors.push(...checkCapacites(pb.capacites, { where, required: true, index: prog.capacites, niveau: prog.niveau }));
  if (!nonEmpty(pb.title)) errors.push(`${where}: title manquant`);
  if (!nonEmpty(pb.statement)) errors.push(`${where}: statement (énoncé) manquant`);
  checkMath(pb.title, `${where}.title`, errors);
  checkMath(pb.statement, `${where}.statement`, errors);
  for (const k of ['method', 'correction']) {
    if (!Array.isArray(pb[k]) || !pb[k].length || !pb[k].every(nonEmpty)) errors.push(`${where}: ${k} manquant (liste d'étapes)`);
    (pb[k] || []).forEach((s, i) => checkMath(s, `${where}.${k}[${i}]`, errors));
  }
  checkOriginReview(pb, where, errors, prog.practice);
  return errors;
}

function validateBlock(b, where) {
  const errors = [];
  if (!isObj(b) || !BLOCK_TYPES.includes(b.type)) return [`${where}: type de bloc inconnu « ${b?.type} » (${BLOCK_TYPES.join(', ')})`];
  if (b.type === 'text') { if (!nonEmpty(b.text)) errors.push(`${where}: texte vide`); checkMath(b.text, where, errors); }
  if (b.type === 'box') {
    if (!BOX_VARIANTS.includes(b.variant)) errors.push(`${where}: variant doit être ${BOX_VARIANTS.join(', ')}`);
    if (!nonEmpty(b.text)) errors.push(`${where}: texte vide`);
    checkMath(b.text, where, errors);
  }
  if (b.type === 'list') {
    if (!Array.isArray(b.items) || !b.items.length || !b.items.every(nonEmpty)) errors.push(`${where}: items manquants`);
    (b.items || []).forEach((it, i) => checkMath(it, `${where}.items[${i}]`, errors));
  }
  if (b.type === 'figure') checkSvg(b.svg, where, errors);
  return errors;
}

/**
 * @param published — true for courses/ (what students see): every question must be
 *   review.status "approved" (a draft is NEVER published) and a Sous-partie may be
 *   empty (« Bientôt disponible »). false for drafts/: at least one QCM per Sous-partie.
 */
export function validateLesson(lesson, { filiere, niveau, matiere, chapter, id, mode, published = false } = {}, prog = {}) {
  const errors = [];
  if (!isObj(lesson) || lesson.schema !== SCHEMAS.lesson) return [`leçon: schema doit être « ${SCHEMAS.lesson} »`];
  const expect = { filiere, niveau, matiere, chapter, id };
  const lessonMode = lesson.mode ?? 'cours';
  if (!CHAPTER_MODES.includes(lessonMode)) errors.push(`leçon: mode doit être ${CHAPTER_MODES.join(' ou ')}`);
  if (mode && lessonMode !== mode) errors.push(`leçon: mode « ${lessonMode} » ≠ mode du chapitre « ${mode} »`);
  const practice = lessonMode === 'entrainement';
  Object.entries(expect).forEach(([k, v]) => { if (v && lesson[k] !== v) errors.push(`leçon: ${k} « ${lesson[k]} » ≠ attendu « ${v} »`); });
  if (!ID_RE.test(lesson.id || '')) errors.push('leçon: id invalide');
  if (!LANGS.includes(lesson.language)) errors.push(`leçon: language doit être ${LANGS.join(', ')}`);
  if (!nonEmpty(lesson.title)) errors.push('leçon: title manquant');
  checkMath(lesson.title, 'leçon.title', errors);
  if (lesson.objectives !== undefined && (!Array.isArray(lesson.objectives) || !lesson.objectives.every(nonEmpty))) errors.push('leçon: objectives doit être une liste de textes');
  if (lesson.review !== undefined && !['draft', 'approved'].includes(lesson.review?.status)) errors.push('leçon: review.status doit être draft ou approved');
  if (published && lesson.review?.status !== 'approved') errors.push('leçon: brouillon dans courses/ — un brouillon n\'est jamais publié aux élèves (review.status doit être approved)');
  const lp = { capacites: prog.capacites ?? null, niveau: lesson.niveau, practice };
  errors.push(...checkCapacites(lesson.capacites, { where: 'leçon', index: lp.capacites, niveau: lp.niveau }));
  const paras = Array.isArray(lesson.paragraphs) ? lesson.paragraphs : [];
  if (!paras.length) errors.push('leçon: aucun paragraphe');
  const seenP = new Set();
  const seenEx = new Set();
  paras.forEach((p, i) => {
    const wp = `§${i + 1}`;
    checkIdUnique(p.id, seenP, wp, errors);
    if (p.number !== i + 1) errors.push(`${wp}: number doit être ${i + 1}`);
    if (!nonEmpty(p.title)) errors.push(`${wp}: title manquant`);
    checkMath(p.title, `${wp}.title`, errors);
    if (!practice && (!Array.isArray(p.blocks) || !p.blocks.length)) errors.push(`${wp}: aucun bloc de cours`);
    if (p.blocks !== undefined && !Array.isArray(p.blocks)) errors.push(`${wp}: blocks doit être une liste`);
    (Array.isArray(p.blocks) ? p.blocks : []).forEach((b, j) => errors.push(...validateBlock(b, `${wp}.bloc[${j + 1}]`)));
    if (!Array.isArray(p.exercises)) errors.push(`${wp}: exercises doit être une liste (même vide)`);
    else if (practice && !published && !p.exercises.length) errors.push(`${wp}: une sous-partie d'entraînement commence par au moins un QCM`);
    (p.exercises || []).forEach((ex, j) => {
      const we = `${wp}.exercice[${j + 1}]`;
      checkIdUnique(ex?.id, seenEx, we, errors);
      errors.push(...validateExercise(ex, we, lp));
      if (published && ex?.review?.status !== 'approved') errors.push(`${we}: question « ${ex?.id} » non approuvée dans courses/ — un brouillon n'est jamais publié aux élèves`);
    });
    if (p.problems !== undefined && !Array.isArray(p.problems)) errors.push(`${wp}: problems doit être une liste`);
    (Array.isArray(p.problems) ? p.problems : []).forEach((pb, j) => {
      const we = `${wp}.méthode[${j + 1}]`;
      checkIdUnique(pb?.id, seenEx, we, errors);
      errors.push(...validateProblem(pb, we, lp));
      if (published && pb?.review?.status !== 'approved') errors.push(`${we}: exercice « ${pb?.id} » non approuvé dans courses/ — un brouillon n'est jamais publié aux élèves`);
    });
  });
  return errors;
}

// ── fiche (chapter summary) ─────────────────────────────────
export function validateFiche(fiche, { filiere, niveau, matiere, chapter } = {}) {
  const errors = [];
  if (!isObj(fiche) || fiche.schema !== SCHEMAS.fiche) return [`fiche: schema doit être « ${SCHEMAS.fiche} »`];
  Object.entries({ filiere, niveau, matiere, chapter }).forEach(([k, v]) => { if (v && fiche[k] !== v) errors.push(`fiche: ${k} « ${fiche[k]} » ≠ attendu « ${v} »`); });
  if (!nonEmpty(fiche.title)) errors.push('fiche: title manquant');
  if (!Array.isArray(fiche.sections) || !fiche.sections.length) errors.push('fiche: aucune section');
  (fiche.sections || []).forEach((s, i) => {
    const ws = `fiche.section[${i + 1}]`;
    if (!nonEmpty(s.title)) errors.push(`${ws}: title manquant`);
    if (!Array.isArray(s.items) || !s.items.length || !s.items.every(nonEmpty)) errors.push(`${ws}: items manquants`);
    (s.items || []).forEach((it, j) => checkMath(it, `${ws}.items[${j + 1}]`, errors));
  });
  return errors;
}

// ── national exams catalogue (structure only for now) ───────
export const EXAM_LICENSES_OK = ['permission', 'own-work', 'public-domain'];
export const EXAM_LICENSES = [...EXAM_LICENSES_OK, 'unknown'];
/** 'entrainement' = the teacher's own bac-style paper (not an official session). */
export const EXAM_SESSIONS = ['entrainement', 'normale', 'rattrapage'];

/**
 * An exam may be SHOWN only if published AND its right to publish is clear.
 * Ministry exams stay unpublished until the teacher decides (copyright).
 */
export function isExamPublishable(e) {
  return e?.published === true && EXAM_LICENSES_OK.includes(e?.license?.status);
}

export function validateExamCatalog(cat) {
  const errors = [];
  if (!isObj(cat) || cat.schema !== 'mcf-examens/1') return ['examens: schema doit être « mcf-examens/1 »'];
  if (!Array.isArray(cat.exams)) return ['examens: exams doit être une liste'];
  const seen = new Set();
  cat.exams.forEach((e, i) => {
    const w = `examen[${i}]`;
    checkIdUnique(e?.id, seen, w, errors);
    ['filiere', 'niveau', 'matiere'].forEach((k) => { if (!ID_RE.test(e?.[k] || '')) errors.push(`${w}: ${k} invalide`); });
    if (!Number.isInteger(e?.year) || e.year < 1990 || e.year > 2100) errors.push(`${w}: year invalide`);
    if (!EXAM_SESSIONS.includes(e?.session)) errors.push(`${w}: session doit être ${EXAM_SESSIONS.join(', ')}`);
    if (!nonEmpty(e?.title)) errors.push(`${w}: title manquant`);
    if (!EXAM_LICENSES.includes(e?.license?.status)) errors.push(`${w}: license.status doit être ${EXAM_LICENSES.join(', ')}`);
    if (e?.published === true && !isExamPublishable(e)) errors.push(`${w}: publié sans droit de publication clair (license.status = « ${e?.license?.status} »)`);
    if (e?.published === true && !nonEmpty(e?.source?.name)) errors.push(`${w}: source.name obligatoire pour publier`);
    if (e?.published === true && e?.file !== `${e.year}/${e.id}.json`) errors.push(`${w}: file doit être « ${e?.year}/${e?.id}.json »`);
  });
  return errors;
}

// ── bac-style paper (own work of the teacher) ───────────────
/**
 * One paper = one JSON file courses/examens/<year>/<id>.json (schema mcf-sujet/1):
 * metadata + exercises; each exercise = statement blocks + QCM questions
 * (same QCM format as the lessons: 6 choices, hint, detailed correction).
 */
export function validatePaper(paper, { id, year } = {}, prog = {}) {
  const errors = [];
  if (!isObj(paper) || paper.schema !== SCHEMAS.paper) return [`sujet: schema doit être « ${SCHEMAS.paper} »`];
  if (id && paper.id !== id) errors.push(`sujet: id « ${paper.id} » ≠ attendu « ${id} »`);
  if (year && paper.year !== year) errors.push(`sujet: year « ${paper.year} » ≠ attendu « ${year} »`);
  ['filiere', 'niveau', 'matiere'].forEach((k) => { if (!ID_RE.test(paper[k] || '')) errors.push(`sujet: ${k} invalide`); });
  if (!LANGS.includes(paper.language)) errors.push(`sujet: language doit être ${LANGS.join(', ')}`);
  if (!nonEmpty(paper.title)) errors.push('sujet: title manquant');
  if (paper.durationMinutes !== undefined && !(Number.isInteger(paper.durationMinutes) && paper.durationMinutes > 0)) errors.push('sujet: durationMinutes doit être un entier > 0');
  if (paper.review !== undefined && !['draft', 'approved'].includes(paper.review?.status)) errors.push('sujet: review.status doit être draft ou approved');
  const pp = { capacites: prog.capacites ?? null, niveau: paper.niveau };
  const exs = Array.isArray(paper.exercises) ? paper.exercises : [];
  if (!exs.length) errors.push('sujet: aucun exercice');
  const seenE = new Set(); const seenQ = new Set();
  exs.forEach((ex, i) => {
    const we = `exercice ${i + 1}`;
    checkIdUnique(ex?.id, seenE, we, errors);
    if (ex?.number !== i + 1) errors.push(`${we}: number doit être ${i + 1}`);
    if (!nonEmpty(ex?.title)) errors.push(`${we}: title manquant`);
    if (ex?.points !== undefined && !(Number(ex.points) > 0)) errors.push(`${we}: points doit être > 0`);
    (ex?.statement || []).forEach((b, j) => errors.push(...validateBlock(b, `${we}.énoncé[${j + 1}]`)));
    const qs = Array.isArray(ex?.questions) ? ex.questions : [];
    if (!qs.length) errors.push(`${we}: aucune question`);
    qs.forEach((q, j) => {
      const wq = `${we}.question[${j + 1}]`;
      checkIdUnique(q?.id, seenQ, wq, errors);
      errors.push(...validateExercise(q, wq, pp));
    });
  });
  return errors;
}

export function paperStats(paper) {
  const exercises = paper.exercises || [];
  return { exercises: exercises.length, questions: exercises.reduce((n, e) => n + (e.questions || []).length, 0), points: exercises.reduce((n, e) => n + (Number(e.points) || 0), 0) };
}

/** Counts used by the UI (lesson size). */
export function lessonStats(lesson) {
  const paragraphs = lesson.paragraphs || [];
  const stats = { paragraphs: paragraphs.length, exercises: paragraphs.reduce((n, p) => n + (p.exercises || []).length, 0) };
  const problems = paragraphs.reduce((n, p) => n + (p.problems || []).length, 0);
  return problems ? { ...stats, problems } : stats;
}
