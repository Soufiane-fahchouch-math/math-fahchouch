// Node only: the real courses/ folder and the template must always be valid.
import { readFileSync, existsSync } from 'node:fs';
import { describe, test, assert } from './harness.js';
import { validateLesson, validatePaper } from '../src/lib/courses.js';
import { validateCoursesTree, validateDraftsTree } from '../tools/validate-courses.mjs';
import { validateProgramme, indexProgramme } from '../src/lib/programme.js';
import { validateQuestion } from '../src/lib/questionImport.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

describe('courses folder', () => {
  test('the whole courses/ tree is valid (catalog → index → lessons → fiches)', () => {
    const { errors, counts } = validateCoursesTree();
    assert.deepEqual(errors, []);
    assert.ok(counts.matieres >= 2, 'Maths 1BAC SM and 2BAC SM expected');
    assert.ok(counts.lessons >= 1);
  });
  test('drafts/ is valid and courses/ holds exactly the approved questions (no draft published)', async () => {
    const { errors, counts } = await validateDraftsTree();
    assert.deepEqual(errors, []);
    assert.ok(counts.items >= 1, 'draft questions expected in drafts/');
  });
  test('the lesson template is valid', () => {
    assert.deepEqual(validateLesson(read('templates/lesson-template.json')), []);
  });
  test('the bac-style paper template is valid', () => {
    assert.deepEqual(validatePaper(read('templates/sujet-template.json')), []);
  });
  test('published bac-style papers are own work (never an official paper)', () => {
    const cat = read('courses/examens/catalog.json');
    cat.exams.filter((e) => e.published).forEach((e) => assert.ok(['own-work', 'permission', 'public-domain'].includes(e.license.status), e.id));
  });
  test('the JSON Schema for the agent agrees with the validator (6 options, required fields)', () => {
    const schema = read('courses/schema/lesson.schema.json');
    const ex = schema.$defs.exercise;
    assert.equal(ex.properties.options.minItems, 6);
    assert.equal(ex.properties.options.maxItems, 6);
    ['id', 'capacites', 'difficulty', 'question', 'options', 'answer', 'hint', 'correction'].forEach((k) => assert.ok(ex.required.includes(k), k));
    assert.equal(schema.properties.schema.const, 'mcf-lesson/1');
  });
});

// The programme file is PRIVATE (sources-private/, never pushed): these checks
// run on the teacher's computer only; in CI they are skipped.
const PROG_PATH = 'sources-private/programme/tawjihat-sm-maths.json';
const hasProg = existsSync(new URL(`../${PROG_PATH}`, import.meta.url));
if (hasProg) describe('official programme (sources-private, local only)', () => {
  const prog = read(PROG_PATH);
  const index = indexProgramme(prog);
  test('the Tawjihat file is valid (unique ids prefixed by their niveau)', () => {
    assert.deepEqual(validateProgramme(prog), []);
    assert.ok(index.size >= 100, `${index.size} capacités`);
  });
  test('practice bank and import templates only use capacités of the programme', () => {
    const qs = [...read('practice-bank/bank.json').questions, ...read('templates/questions-example.json').questions];
    qs.forEach((q) => {
      const errs = validateQuestion(q, { mode: 'practice', capacites: index }).filter((e) => e.startsWith('capacite'));
      assert.deepEqual(errs, [], q.id);
    });
  });
});

// ── chapter lock ────────────────────────────────────────────
// « Les fonctions numériques » is CLOSED to students while the teacher reviews it.
// The teacher reads it on his own computer: python tools/serve.py --drafts (http://localhost:8090/).
// These tests exist so the chapter cannot be reopened by accident; opening it is
// a deliberate act: remove "locked": true from courses/sm/1bac/maths/index.json.
describe('chapter lock (fonctions numériques stays closed to students)', () => {
  const srcOf = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

  test('the chapter is locked in index.json', () => {
    const idx = read('courses/sm/1bac/maths/index.json');
    const ch = idx.chapters.find((c) => c.id === 'fonctions-numeriques');
    assert.ok(ch, 'chapter fonctions-numeriques expected');
    assert.equal(ch.locked, true, 'fonctions-numeriques must stay "locked": true until the teacher opens it');
  });

  test('no question of the locked chapter is published to students', () => {
    const idx = read('courses/sm/1bac/maths/index.json');
    const ch = idx.chapters.find((c) => c.id === 'fonctions-numeriques');
    let n = 0;
    for (const l of ch.lessons || []) {
      const lesson = read(`courses/sm/1bac/maths/${l.file}`);
      for (const para of lesson.paragraphs || []) n += (para.exercises || []).length + (para.problems || []).length;
    }
    assert.equal(n, 0, 'a locked chapter must publish no question at all');
  });

  test('the semester screen lists a locked chapter without a link', () => {
    const screen = srcOf('src/screens/semestre.js');
    assert.ok(screen.includes('chapters.filter(({ chapter }) => !isLocked(chapter))'), 'the Entraînement card ignores locked chapters');
    assert.ok(screen.includes('isLocked(chapter)'), 'the chapter list follows the lock');
  });

  test('typing the address of a locked chapter gives « Bientôt disponible »', () => {
    const screen = srcOf('src/screens/training.js');
    assert.ok(screen.includes("code: 'locked'"), 'loadPracticeChapter refuses a locked chapter');
    assert.ok(screen.includes("e?.code === 'locked'") && screen.includes('soonPage('), 'render() shows the « Bientôt disponible » page');
  });

  test('a locked chapter is absent from the search index and from the offline cache', () => {
    const repo = srcOf('src/courses/repo.js');
    assert.equal((repo.match(/if \(isLocked\(ch\)\) continue;/g) || []).length, 2, 'both loops skip locked chapters');
  });

  test('a devoir cannot point at a locked chapter', () => {
    assert.ok(srcOf('tools/validate-courses.mjs').includes('if (isLocked(ch)) continue;'), 'the validator refuses it');
  });
});
