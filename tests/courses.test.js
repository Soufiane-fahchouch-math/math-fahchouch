import { describe, test, assert } from './harness.js';
import { validateCatalog, validateMatiereIndex, validateLesson, validateExercise, validateFiche, listMatieres, lessonStats, isLocked, isControleLocked, chaptersOfNiveau, approvedOnly, paraCount, levelChoices, seriesItems } from '../src/lib/courses.js';

const opt = (ids = 'abcdef') => ids.split('').map((id, i) => ({ id, text: `$${i + 1}$` }));
const exercise = (over = {}) => ({ id: 'p1-q1', capacites: ['1bac.suites.c3'], difficulty: 'easy', question: 'Combien ?', options: opt(), answer: 'a', hint: 'Indice', correction: ['Étape'], ...over });
const lesson = (over = {}) => ({
  schema: 'mcf-lesson/1', id: 'l1', filiere: 'sm', niveau: '1bac', matiere: 'maths', chapter: 'ch', language: 'fr', title: 'Leçon',
  paragraphs: [{ id: 'p1', number: 1, title: 'Def', blocks: [{ type: 'text', text: 'Cours $x$' }], exercises: [exercise()] }],
  ...over,
});

describe('courses: catalog & index', () => {
  const catalog = { schema: 'mcf-catalog/1', filieres: [{ id: 'sm', label: { fr: 'SM' }, niveaux: [{ id: '1bac', label: { fr: '1' }, matieres: [{ id: 'maths', label: { fr: 'M' }, index: 'sm/1bac/maths/index.json' }] }] }] };
  test('valid catalog, flat list of matières', () => {
    assert.deepEqual(validateCatalog(catalog), []);
    assert.equal(listMatieres(catalog)[0].key, 'sm/1bac/maths');
  });
  test('adding Physique-Chimie is data only (new entry validates)', () => {
    const withPc = structuredClone(catalog);
    withPc.filieres[0].niveaux[0].matieres.push({ id: 'pc', label: { fr: 'Physique-Chimie' }, index: 'sm/1bac/pc/index.json' });
    assert.deepEqual(validateCatalog(withPc), []);
    assert.equal(listMatieres(withPc).length, 2);
  });
  test('catalog errors: wrong index path, duplicate id, missing label', () => {
    const bad = structuredClone(catalog);
    bad.filieres[0].niveaux[0].matieres.push({ id: 'maths', label: {}, index: 'x.json' });
    const e = validateCatalog(bad).join('\n');
    ['id en double', 'label.fr manquant', 'index doit être'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('index: file path must follow chapter/lesson ids', () => {
    const idx = { schema: 'mcf-matiere/1', filiere: 'sm', niveau: '1bac', matiere: 'maths', chapters: [{ id: 'ch', number: 1, title: { fr: 'C' }, lessons: [{ id: 'l1', title: { fr: 'L' }, file: 'ch/l1.json' }] }] };
    assert.deepEqual(validateMatiereIndex(idx, { filiere: 'sm', niveau: '1bac', matiere: 'maths' }), []);
    idx.chapters[0].lessons[0].file = 'autre/l1.json';
    assert.ok(validateMatiereIndex(idx).some((e) => e.includes('file doit être')));
  });
});

describe('courses: lesson validation', () => {
  test('a correct lesson has no error; stats', () => {
    assert.deepEqual(validateLesson(lesson(), { chapter: 'ch', id: 'l1' }), []);
    assert.deepEqual(lessonStats(lesson()), { paragraphs: 1, exercises: 1 });
  });
  test('QCM must have exactly 6 options, a valid answer, hint and correction', () => {
    const e = validateExercise(exercise({ options: opt('abcde'), answer: 'z', hint: '', correction: [] }), 'q').join('\n');
    ['exactement 6 choix', "n'est pas parmi les choix", 'hint', 'correction détaillée'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('duplicate option texts, misconception on the right answer, bad difficulty', () => {
    const o = opt(); o[1].text = o[0].text;
    const e = validateExercise(exercise({ options: o, misconceptions: { a: 'x' }, difficulty: 'expert' }), 'q').join('\n');
    ['même texte', 'bonne réponse', 'difficulty'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('unclosed LaTeX is caught everywhere (block, question, option)', () => {
    const l = lesson();
    l.paragraphs[0].blocks[0].text = 'Soit $f(x';
    l.paragraphs[0].exercises[0].question = 'Que vaut $x ?';
    assert.ok(validateLesson(l).filter((e) => e.includes('LaTeX')).length >= 2);
  });
  test('path consistency, paragraph numbering, unique ids, unknown block type', () => {
    const l = lesson({ chapter: 'autre' });
    l.paragraphs.push({ id: 'p1', number: 5, title: 'B', blocks: [{ type: 'video', url: 'x' }], exercises: [exercise()] });
    const e = validateLesson(l, { chapter: 'ch' }).join('\n');
    ['chapter', 'number doit être 2', 'id en double', 'type de bloc inconnu'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('SVG with script is refused', () => {
    const l = lesson();
    l.paragraphs[0].blocks.push({ type: 'figure', svg: '<svg><script>alert(1)</script></svg>' });
    assert.ok(validateLesson(l).some((e) => e.includes('SVG interdit')));
  });
  test('fiche validation', () => {
    const f = { schema: 'mcf-fiche/1', filiere: 'sm', niveau: '1bac', matiere: 'maths', chapter: 'ch', title: 'Fiche', sections: [{ title: 'S', items: ['$a$'] }] };
    assert.deepEqual(validateFiche(f, { chapter: 'ch' }), []);
    assert.ok(validateFiche({ ...f, sections: [] }).length > 0);
  });
});

import { splitBold } from '../src/ui/math.js';
import { emptyProgress, recordExercise, setParagraphState, lessonProgress, overallProgress, toggleFavorite, toReview, itemKey, UNDERSTOOD, NOT_UNDERSTOOD } from '../src/courses/progress.js';

describe('courses: text & progress', () => {
  test('**bold** may contain math', () => {
    assert.deepEqual(splitBold('a **b $x$** c'), [{ bold: false, value: 'a ' }, { bold: true, value: 'b $x$' }, { bold: false, value: ' c' }]);
  });
  test('exercise results and lesson progress', () => {
    const p = emptyProgress();
    const L = 'sm/1bac/maths/ch/l1';
    const lesson = { paragraphs: [{ id: 'p1', exercises: [{ id: 'q1' }, { id: 'q2' }] }, { id: 'p2', exercises: [] }] };
    recordExercise(p, itemKey(L, 'q1'), false);
    recordExercise(p, itemKey(L, 'q1'), true);
    assert.deepEqual({ ok: p.exercises[itemKey(L, 'q1')].ok, tries: p.exercises[itemKey(L, 'q1')].tries, firstOk: p.exercises[itemKey(L, 'q1')].firstOk }, { ok: true, tries: 2, firstOk: false });
    setParagraphState(p, itemKey(L, 'p1'), UNDERSTOOD);
    setParagraphState(p, itemKey(L, 'p2'), NOT_UNDERSTOOD, 5);
    const lp = lessonProgress(p, L, lesson);
    assert.deepEqual([lp.understood, lp.notUnderstood, lp.solved, lp.exercises, lp.percent], [1, 1, 1, 2, 50]);
    assert.equal(overallProgress(p, [{ key: L, lesson }]).started, 1);
    assert.equal(toReview(p)[0].key, itemKey(L, 'p2'));
  });
  test('clicking the same § state twice clears it; favorites toggle', () => {
    const p = emptyProgress();
    setParagraphState(p, 'k', UNDERSTOOD);
    setParagraphState(p, 'k', UNDERSTOOD);
    assert.equal(p.paragraphs.k, undefined);
    toggleFavorite(p, 'f', { title: 'T' });
    assert.equal(p.favorites.f.title, 'T');
    toggleFavorite(p, 'f', {});
    assert.equal(p.favorites.f, undefined);
  });
});

import { normalize, buildIndex, searchIndex } from '../src/courses/search.js';

describe('courses: search', () => {
  const lesson = {
    title: 'Suites arithmétiques', summary: 'Définition et somme',
    paragraphs: [
      { id: 'definition', number: 1, title: 'Définition', blocks: [{ type: 'text', text: 'La **raison** $r$ : $u_{n+1}=u_n+r$' }], exercises: [] },
      { id: 'somme', number: 2, title: 'Somme des termes', blocks: [{ type: 'box', variant: 'theorem', text: '$\\dfrac{n(n+1)}{2}$' }], exercises: [{ question: 'Calculer 1+2+…+100' }] },
    ],
  };
  const index = buildIndex([{ key: 'k', href: '#/lesson/x', matiereLabel: 'Maths', chapterLabel: 'Suites', lesson }]);
  test('normalize removes accents, LaTeX commands and symbols', () => {
    assert.equal(normalize('Définition de $\\dfrac{a}{b}$'), 'definition de a b');
  });
  test('accent-insensitive, all words must match, title first', () => {
    const r = searchIndex(index, 'definition');
    assert.equal(r[0].title, '§1 Définition');
    assert.equal(searchIndex(index, 'raison somme').length, 0);
    assert.equal(searchIndex(index, 'raison')[0].paragraphId, 'definition');
    assert.ok(searchIndex(index, 'SUITES ARITH').some((e) => e.type === 'lesson'));
  });
  test('short queries return nothing', () => {
    assert.deepEqual(searchIndex(index, 'a'), []);
  });
});

import { validateExamCatalog, isExamPublishable } from '../src/lib/courses.js';

describe('courses: national exams (copyright guard)', () => {
  const exam = (over = {}) => ({ id: 'bac-2025-sm', filiere: 'sm', niveau: '2bac', matiere: 'maths', year: 2025, session: 'normale', title: 'Bac 2025', license: { status: 'unknown' }, published: false, ...over });
  test('an unpublished entry with unknown rights is valid (structure only)', () => {
    assert.deepEqual(validateExamCatalog({ schema: 'mcf-examens/1', exams: [exam()] }), []);
    assert.ok(!isExamPublishable(exam()));
  });
  test('publishing with unknown rights is REFUSED by the validator', () => {
    const e = validateExamCatalog({ schema: 'mcf-examens/1', exams: [exam({ published: true, source: { name: 'X' }, file: '2025/bac-2025-sm.json' })] });
    assert.ok(e.some((x) => x.includes('sans droit de publication')));
  });
  test('own work with a source can be published', () => {
    const ok = exam({ published: true, license: { status: 'own-work' }, source: { name: 'Prof' }, file: '2025/bac-2025-sm.json' });
    assert.deepEqual(validateExamCatalog({ schema: 'mcf-examens/1', exams: [ok] }), []);
    assert.ok(isExamPublishable(ok));
  });
});

describe('courses: capacités of the official programme', () => {
  const index = new Map([['1bac.suites.c3', {}], ['1bac.suites.c4', {}]]);
  test('every QCM must name at least one capacité', () => {
    assert.ok(validateExercise(exercise({ capacites: undefined }), 'q').some((e) => e.includes('capacites manquantes')));
    assert.ok(validateExercise(exercise({ capacites: [] }), 'q').some((e) => e.includes('capacites vide')));
  });
  test('ids are checked: format, niveau of the lesson, existence in the programme', () => {
    const l = lesson();
    l.paragraphs[0].exercises = [
      exercise({ id: 'a1', capacites: ['suites'] }),
      exercise({ id: 'a2', capacites: ['2bac.suites.c3'] }),
      exercise({ id: 'a3', capacites: ['1bac.suites.c9'] }),
      exercise({ id: 'a4', capacites: ['1bac.suites.c4', '1bac.suites.c4'] }),
    ];
    const e = validateLesson(l, {}, { capacites: index }).join('\n');
    ['invalide « suites »', "n'est pas du niveau 1bac", 'inconnue « 1bac.suites.c9 »', 'en double'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('a lesson whose capacités all exist is valid; lesson-level list is optional', () => {
    assert.deepEqual(validateLesson(lesson({ capacites: ['1bac.suites.c4'] }), {}, { capacites: index }), []);
    assert.ok(validateLesson(lesson({ capacites: ['1bac.x.c1'] }), {}, { capacites: index }).some((e) => e.startsWith('leçon:')));
  });
});

describe('courses: practice chapters (mode entrainement)', () => {
  const problem = (over = {}) => ({ id: 'p1-m1', capacites: ['1bac.suites.c3'], title: 'Montrer', statement: 'Montrer que $A \subset B$.', method: ['Soit $x \in A$.'], correction: ['▶ Étape 1 : …'], origin: 'new', review: { status: 'draft' }, ...over });
  const practice = (over = {}) => lesson({
    mode: 'entrainement',
    paragraphs: [{ id: 'p1', number: 1, title: 'Sous-partie', exercises: [exercise({ origin: 'new', review: { status: 'draft' } })], problems: [problem()] }],
    ...over,
  });
  test('no course blocks needed; problems counted', () => {
    assert.deepEqual(validateLesson(practice(), { mode: 'entrainement' }), []);
    assert.deepEqual(lessonStats(practice()), { paragraphs: 1, exercises: 1, problems: 1 });
  });
  test('a cours chapter still needs blocks; lesson mode must match the chapter', () => {
    const l = practice(); delete l.mode;
    const e = validateLesson(l, { mode: 'entrainement' }).join('\n');
    ['aucun bloc de cours', 'mode « cours » ≠ mode du chapitre'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('every Sous-partie starts with a QCM; origin required; PDF copies refused', () => {
    const l = practice();
    l.paragraphs[0].exercises[0].origin = 'pdf';
    l.paragraphs.push({ id: 'p2', number: 2, title: 'Vide', exercises: [] });
    const e = validateLesson(l).join('\n');
    ['au moins un QCM', 'origin doit être'].forEach((s) => assert.ok(e.includes(s), s));
    const l2 = practice(); delete l2.paragraphs[0].exercises[0].origin;
    assert.ok(validateLesson(l2).some((x) => x.includes('origin manquant')));
  });
  test('problem: statement, method, correction, capacités, LaTeX; unique ids with QCMs', () => {
    const l = practice();
    l.paragraphs[0].problems = [problem({ id: 'p1-q1', statement: 'Soit $x', method: [], capacites: [] , review: { status: 'ok' } })];
    const e = validateLesson(l).join('\n');
    ['id en double', 'LaTeX', 'method manquant', 'capacites vide', 'review.status'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('index: chapter mode is cours or entrainement', () => {
    const idx = { schema: 'mcf-matiere/1', filiere: 'sm', niveau: '1bac', matiere: 'maths', chapters: [{ id: 'ch', number: 1, mode: 'quiz', title: { fr: 'C' }, lessons: [] }] };
    assert.ok(validateMatiereIndex(idx).some((e) => e.includes('mode doit être')));
    idx.chapters[0].mode = 'entrainement';
    assert.ok(validateMatiereIndex(idx).some((e) => e.includes('semestre manquant')), 'a practice chapter needs its semester');
    idx.chapters[0].semestre = 's1';
    assert.deepEqual(validateMatiereIndex(idx), []);
    // Le semestre reste une information du chapitre : son format est verifie, rien d'autre.
    idx.chapters[0].semestre = 'S 1';
    assert.ok(validateMatiereIndex(idx).some((e) => e.includes('semestre invalide')));
  });
});

describe('courses: locks and semesters are data', () => {
  const cat = () => ({ schema: 'mcf-catalog/1', filieres: [{ id: 'sm', label: { fr: 'SM' }, niveaux: [
    { id: '1bac', label: { fr: '1' }, controleLocked: true, matieres: [{ id: 'maths', label: { fr: 'M' }, index: 'sm/1bac/maths/index.json' }] },
    { id: '2bac', label: { fr: '2' }, locked: true, matieres: [] }] }] });
  test('locked: true on a level is valid; anything else is refused', () => {
    assert.deepEqual(validateCatalog(cat()), []);
    const c = cat(); c.filieres[0].niveaux[1].locked = 'yes';
    assert.ok(validateCatalog(c).some((e) => e.includes('locked doit être true ou false')));
    const d = cat(); d.filieres[0].niveaux[0].controleLocked = 'oui';
    assert.ok(validateCatalog(d).some((e) => e.includes('controleLocked doit être true ou false')));
  });
  test('a catalog that still has semestres is refused (they no longer exist)', () => {
    const c = cat(); c.filieres[0].niveaux[0].semestres = [{ id: 's1', label: { fr: 'S1' } }];
    assert.ok(validateCatalog(c).some((e) => e.includes("semestres n'existe plus")));
  });
  test('isControleLocked closes only the Contrôle card of a level', () => {
    assert.equal(isControleLocked({ id: '1bac', controleLocked: true }), true);
    assert.equal(isControleLocked({ id: '1bac' }), false);
    assert.equal(isLocked({ id: 's1', controleLocked: true }), false);
  });
  test('locked: true on a chapter is valid; anything else is refused', () => {
    const idx = (locked) => ({ schema: 'mcf-matiere/1', filiere: 'sm', niveau: '1bac', matiere: 'maths', chapters: [{ id: 'a', number: 1, mode: 'entrainement', semestre: 's1', title: { fr: 'A' }, ...(locked === undefined ? {} : { locked }) }] });
    assert.deepEqual(validateMatiereIndex(idx(undefined), { semestres: ['s1'] }), []);
    assert.deepEqual(validateMatiereIndex(idx(true), { semestres: ['s1'] }), []);
    assert.ok(validateMatiereIndex(idx('oui')).some((e) => e.includes('locked doit être true ou false')));
  });
  test('isLocked also closes a chapter', () => {
    assert.equal(isLocked({ id: 'a', locked: true }), true);
    assert.equal(isLocked({ id: 'a' }), false);
  });
  test('isLocked / chaptersOfNiveau : every chapter of the level, in order, both semesters', () => {
    const niv = cat().filieres[0].niveaux;
    assert.equal(isLocked(niv[0]), false);
    assert.equal(isLocked(niv[1]), true);
    const idx = { chapters: [{ id: 'b', number: 2, mode: 'entrainement', semestre: 's1' }, { id: 'a', number: 1, mode: 'entrainement', semestre: 's1' }, { id: 'c', number: 3, mode: 'entrainement', semestre: 's2' }, { id: 'd', number: 4, semestre: 's1' }] };
    // « d » n'est pas un chapitre d'entraînement : il reste dehors. « c » est du S2 : il est là.
    assert.deepEqual(chaptersOfNiveau(idx).map((c) => c.id), ['a', 'b', 'c']);
  });
});

describe('courses: a draft is never published to students', () => {
  const ok = { status: 'approved' }; const dr = { status: 'draft' };
  const lesson = (items, review = ok) => ({ schema: 'mcf-lesson/1', id: 'partie-1', filiere: 'sm', niveau: '1bac', matiere: 'maths', chapter: 'ch', mode: 'entrainement', language: 'fr', title: 'P', review,
    paragraphs: [{ id: 'sp1', number: 1, title: 'A', exercises: items }, { id: 'sp2', number: 2, title: 'B', exercises: [] }] });
  const ex = (id, review) => ({ id, capacites: ['1bac.ensembles.c1'], difficulty: 'easy', question: 'Q ?', options: opt(), answer: 'a', hint: 'h', correction: ['c'], origin: 'new', review });
  test('published (courses/): every question approved, empty Sous-parties allowed', () => {
    assert.deepEqual(validateLesson(lesson([ex('q1', ok)]), { mode: 'entrainement', published: true }), []);
    assert.ok(validateLesson(lesson([ex('q1', dr)]), { mode: 'entrainement', published: true }).some((e) => e.includes('non approuvée')));
    assert.ok(validateLesson(lesson([ex('q1', ok)], dr), { mode: 'entrainement', published: true }).some((e) => e.includes('brouillon')));
  });
  test('drafts (drafts/): at least one QCM per Sous-partie', () => {
    assert.ok(validateLesson(lesson([ex('q1', dr)], dr), { mode: 'entrainement' }).some((e) => e.includes('au moins un QCM')));
  });
  test('approvedOnly drops every non-approved question (second safety net)', () => {
    const l = approvedOnly(lesson([ex('q1', ok), ex('q2', dr), ex('q3', undefined)]));
    assert.deepEqual(l.paragraphs[0].exercises.map((e) => e.id), ['q1']);
    assert.equal(paraCount(l.paragraphs[1]), 0);
  });
});

describe('level page: three choices', () => {
  const niv = (series) => ({ id: '1bac', series });
  const item = { id: 's1', chapter: 'ensembles-applications', title: { fr: 'Série 1' }, file: 'sm/1bac/maths/series/s1.pdf' };
  const choices = (over = {}) => levelChoices({ f: 'sm', n: '1bac', niv: niv({ locked: true }), openChapters: 3, devoirs: 1, ...over });

  test('always three, in order: cours, séries, devoir', () => {
    assert.deepEqual(choices().map((c) => c.id), ['cours', 'series', 'devoir']);
    assert.deepEqual(choices({ openChapters: 0, devoirs: 0 }).map((c) => c.id), ['cours', 'series', 'devoir']);
  });
  test('open choices keep the existing addresses', () => {
    const [cours, , devoir] = choices();
    assert.equal(cours.href, '#/niveau/sm/1bac/entrainement');
    assert.equal(devoir.href, '#/niveau/sm/1bac/devoir');
  });
  test('a locked choice has no address at all', () => {
    const all = choices({ openChapters: 0, devoirs: 0 });
    assert.ok(all.every((c) => c.locked === true && c.href === null));
  });
  test('séries: removing the lock opens it once there is a series', () => {
    const series = (s) => choices({ niv: niv(s) })[1];
    assert.equal(series({ locked: true, items: [item] }).href, null, 'locked');
    assert.equal(series({ items: [] }).href, null, 'unlocked but empty stays closed');
    assert.equal(series(undefined).href, null, 'no section');
    assert.equal(series({ items: [item] }).href, '#/niveau/sm/1bac/series');
    assert.equal(seriesItems(niv({ locked: true, items: [item] })).length, 0, 'a locked section shows nothing');
  });
  test('validator: accepts the series section, refuses a malformed one', () => {
    const cat = (series) => ({ schema: 'mcf-catalog/1', filieres: [{ id: 'sm', label: { fr: 'SM' }, niveaux: [{ id: '1bac', label: { fr: '1' }, series, matieres: [] }] }] });
    assert.deepEqual(validateCatalog(cat({ locked: true })), []);
    assert.deepEqual(validateCatalog(cat({ items: [item] })), []);
    assert.deepEqual(validateCatalog(cat({ items: [{ ...item, correction: 'sm/1bac/maths/series/s1-c.pdf' }] })), []);
    for (const bad of [[], { locked: 'yes' }, { items: {} }, { items: [{ ...item, chapter: '' }] }, { items: [{ ...item, title: {} }] },
      { items: [{ ...item, file: '../secret.pdf' }] }, { items: [{ ...item, file: 'a.docx' }] }, { items: [item, item] }]) {
      assert.ok(validateCatalog(cat(bad)).length > 0, JSON.stringify(bad));
    }
  });
});
