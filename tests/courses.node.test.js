// Node only: the real courses/ folder and the template must always be valid.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
// The mechanism stays, even though no chapter is locked today (the teacher opened
// « Les fonctions numériques » on 2026-12-03). It is one data flag: "locked": true
// on a chapter in courses/<f>/<n>/<m>/index.json.
describe('chapter lock (the mechanism, for whenever a chapter must be closed)', () => {
  const srcOf = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

  test('a locked chapter publishes no question at all', () => {
    const idx = read('courses/sm/1bac/maths/index.json');
    for (const ch of idx.chapters.filter((c) => c.locked === true)) {
      let n = 0;
      for (const l of ch.lessons || []) {
        const lesson = read(`courses/sm/1bac/maths/${l.file}`);
        for (const para of lesson.paragraphs || []) n += (para.exercises || []).length + (para.problems || []).length;
      }
      assert.equal(n, 0, `${ch.id}: a locked chapter must publish no question`);
    }
  });

  test('the level page and the chapter list follow the lock', () => {
    const niveau = srcOf('src/screens/niveau.js');
    assert.ok(niveau.includes('chapters.filter(({ chapter }) => !isLocked(chapter))'), 'the Entraînement card ignores locked chapters');
    const list = srcOf('src/screens/entrainement.js');
    assert.ok(list.includes('isLocked(chapter)'), 'the chapter list follows the lock');
  });

  test('the site has no semester left: no semestre screen, old addresses redirect', () => {
    const router = srcOf('src/router.js');
    assert.ok(!router.includes('screens/semestre.js'), 'the semestre screen is gone');
    assert.ok(router.includes("{ path: '/niveau/:f/:n/entrainement'"), 'the chapter list hangs off the level');
    for (const p of ['/niveau/:f/:n/:s/entrainement', '/niveau/:f/:n/:s', '/controle/:f/:n/:s']) {
      const line = router.split('\n').find((l) => l.includes(`path: '${p}'`));
      assert.ok(line && line.includes('redirect:'), `${p} must redirect`);
    }
    const cat = read('courses/catalog.json');
    for (const f of cat.filieres) for (const n of f.niveaux) {
      assert.equal(n.semestres, undefined, `${n.id}: catalog.json must not list semestres any more`);
    }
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

// ── every draft Partie must be listed ───────────────────────
// A Partie that exists in drafts/ but is absent from courses/<f>/<n>/<m>/index.json
// is a trap: the teacher can approve its questions and they never reach the site,
// because tools/publish-approved.mjs only writes the Parties listed there.
describe('no draft Partie is forgotten in index.json', () => {
  test('every Partie of drafts/ is listed in its chapter', () => {
    const draftsDir = fileURLToPath(new URL('../drafts', import.meta.url));
    const missing = [];
    for (const f of readdirSync(draftsDir)) {
      if (f === 'legacy' || f === 'approved.json') continue;
      for (const n of readdirSync(`${draftsDir}/${f}`)) {
        for (const m of readdirSync(`${draftsDir}/${f}/${n}`)) {
          const matDir = `${draftsDir}/${f}/${n}/${m}`;
          if (!existsSync(`${matDir}`) || !readdirSync(matDir).length) continue;
          const idxPath = `courses/${f}/${n}/${m}/index.json`;
          if (!existsSync(fileURLToPath(new URL(`../${idxPath}`, import.meta.url)))) continue;
          const idx = read(idxPath);
          for (const ch of readdirSync(matDir)) {
            if (ch.endsWith('.json')) continue; // a file, not a chapter folder
            const chDir = `${matDir}/${ch}`;
            let parts;
            try { parts = readdirSync(chDir).filter((x) => x.endsWith('.json')); } catch { continue; }
            const chapter = (idx.chapters || []).find((c) => c.id === ch);
            if (!chapter) { missing.push(`${f}/${n}/${m}: chapitre « ${ch} » absent de index.json`); continue; }
            const listed = new Set((chapter.lessons || []).map((l) => l.file));
            for (const part of parts) {
              const file = `${ch}/${part}`;
              if (!listed.has(file)) missing.push(`${f}/${n}/${m}: ${file} n'est pas listé dans index.json`);
            }
          }
        }
      }
    }
    assert.deepEqual(missing, [], 'une Partie en brouillon non listée ne sera jamais publiée, même approuvée');
  });
});
