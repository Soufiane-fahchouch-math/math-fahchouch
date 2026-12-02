// Node only: question-by-question approval (tools/approval.mjs, tools/publish-approved.mjs)
// and the closed teacher space.
import { readFileSync } from 'node:fs';
import { describe, test, assert } from './harness.js';
import { itemHash, itemKey, itemState, publishLesson, resolveKey, validateApproved, emptyApproved, stableStringify } from '../tools/approval.mjs';
import { visibleDevoirs } from '../src/lib/devoirs.js';

const ex = (id, over = {}) => ({ id, question: `Q ${id}`, options: [{ id: 'a', text: '1' }], answer: 'a', review: { status: 'draft' }, ...over });
const draft = () => ({ schema: 'mcf-lesson/1', id: 'partie-1', mode: 'entrainement', review: { status: 'draft' }, paragraphs: [
  { id: 'sp1', number: 1, title: 'A', exercises: [ex('q1'), ex('q2')], problems: [ex('pb1')] },
  { id: 'sp2', number: 2, title: 'B', exercises: [ex('q3')] },
] });
const PATH = 'sm/1bac/maths/ch/partie-1';
const approve = (a, item) => { a.approved[itemKey(PATH, item.id)] = { hash: itemHash(item), at: '2026-12-02' }; return a; };

describe('approval: only approved questions reach the students', () => {
  test('stable fingerprint, independent of key order and of the review field', () => {
    assert.equal(stableStringify({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
    assert.equal(itemHash(ex('q1')), itemHash({ ...ex('q1'), review: { status: 'approved' } }));
    assert.ok(itemHash(ex('q1')) !== itemHash(ex('q1', { question: 'autre' })));
  });
  test('nothing approved → every Sous-partie is empty (« Bientôt disponible »)', () => {
    const { lesson, stats } = publishLesson(draft(), PATH, emptyApproved());
    assert.deepEqual(lesson.paragraphs.map((p) => p.exercises.length + (p.problems || []).length), [0, 0]);
    assert.equal(stats.draft, 4);
  });
  test('approved questions are published, marked approved; the others stay out', () => {
    const d = draft();
    const a = approve(approve(emptyApproved(), d.paragraphs[0].exercises[1]), d.paragraphs[0].problems[0]);
    const { lesson, stats } = publishLesson(d, PATH, a);
    assert.deepEqual(lesson.paragraphs[0].exercises.map((e) => [e.id, e.review.status]), [['q2', 'approved']]);
    assert.deepEqual(lesson.paragraphs[0].problems.map((e) => e.id), ['pb1']);
    assert.equal(lesson.paragraphs[1].exercises.length, 0);
    assert.equal(stats.approved, 2);
  });
  test('a question changed after its approval goes back to « à relire »', () => {
    const d = draft();
    const a = approve(emptyApproved(), d.paragraphs[0].exercises[0]);
    assert.equal(itemState(a, itemKey(PATH, 'q1'), d.paragraphs[0].exercises[0]), 'approved');
    d.paragraphs[0].exercises[0].answer = 'b';
    assert.equal(itemState(a, itemKey(PATH, 'q1'), d.paragraphs[0].exercises[0]), 'stale');
    const { lesson, stats } = publishLesson(d, PATH, a);
    assert.equal(lesson.paragraphs[0].exercises.length, 0);
    assert.deepEqual(stats.stale, ['q1']);
  });
  test('short ids resolve when unique; approved.json format is checked', () => {
    const keys = [`${PATH}#q1`, 'sm/1bac/maths/ch/partie-2#q2', 'sm/1bac/maths/ch/partie-2#q1'];
    assert.equal(resolveKey('q2', keys), 'sm/1bac/maths/ch/partie-2#q2');
    assert.throws(() => resolveKey('q1', keys));
    assert.throws(() => resolveKey('zz', keys));
    assert.deepEqual(validateApproved(emptyApproved()), []);
    assert.ok(validateApproved({ schema: 'mcf-approved/1', approved: { 'bad key': { hash: 'x' } } }).length >= 2);
  });
  test('the deploy never copies drafts/ and refuses a draft in the published folder', () => {
    const build = readFileSync(new URL('../tools/build-site.sh', import.meta.url), 'utf8');
    const cp = build.split('\n').filter((l) => l.startsWith('cp '));
    assert.ok(cp.every((l) => !/\bdrafts\b|\btools\b/.test(l)), 'drafts/ and tools/ must never be published');
    assert.ok(build.includes('"status": *"draft"'));
    const ci = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
    assert.ok(ci.includes('publish-approved.mjs --check'));
  });
});

describe('closed teacher space and demo content', () => {
  test('teacher / class routes show « Bientôt disponible » (soon.js) and nothing links to them', () => {
    const router = readFileSync(new URL('../src/router.js', import.meta.url), 'utf8');
    ['/teacher', '/class', '/student', '/exam/:id', '/result/:id', '/practice', '/train/:skill'].forEach((p) => {
      const line = router.split('\n').find((l) => l.includes(`path: '${p}'`));
      assert.ok(line && line.includes('soon.js'), p);
    });
    for (const f of ['home.js', 'niveau.js', 'semestre.js', 'training.js', 'resources.js']) {
      const src = readFileSync(new URL(`../src/screens/${f}`, import.meta.url), 'utf8');
      assert.ok(!/#\/(teacher|class|student)\b/.test(src), f);
    }
  });
  test('demo resources are filtered out for students', () => {
    const src = readFileSync(new URL('../src/screens/resources.js', import.meta.url), 'utf8');
    assert.ok(src.includes("filter((it) => it.demo !== true)"));
  });
  test('visibleDevoirs keeps the devoirs of one level', () => {
    const items = [{ id: 'a', niveau: '1bac' }, { id: 'b', niveau: '2bac' }];
    assert.deepEqual(visibleDevoirs(items, '1bac').map((d) => d.id), ['a']);
    assert.equal(visibleDevoirs(items).length, 2);
  });
});
