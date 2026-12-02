// Entraînement: session logic, device progress, demo control code.
import { describe, test, assert } from './harness.js';
import { buildSteps, buildMixedSteps, parseScope, spScope, partieScope, newSession, recordAnswer, advance, isFinished, scoreFor, resumeCursor, questionCounter, stepKey } from '../src/lib/practiceSession.js';
import { emptyProgress, recordPractice, saveSession, partieStatus, chapterKey, spKey, sessionKey } from '../src/courses/progress.js';
import { isDemoCode, DEMO_CODE } from '../src/lib/controlDemo.js';

const ex = (id) => ({ id, options: [], answer: 'a' });
const para = (id, n, qcms, problems = []) => ({ id, number: n, title: id, exercises: qcms.map(ex), problems: problems.map((p) => ({ id: p })) });
const parts = [
  { id: 'p1', lesson: { paragraphs: [para('s1', 1, ['q1', 'q2'], ['m1']), para('s2', 2, ['q3'])] } },
  { id: 'p2', lesson: { paragraphs: [para('s3', 1, ['q4', 'q5', 'q6'])] } },
];

describe('training: steps and scopes', () => {
  test('scopes parse', () => {
    assert.deepEqual(parseScope('all'), { type: 'all' });
    assert.deepEqual(parseScope(partieScope('p2')), { type: 'partie', lessonId: 'p2' });
    assert.deepEqual(parseScope(spScope('p1', 's2')), { type: 'sp', lessonId: 'p1', paraId: 's2' });
  });
  test('whole chapter: QCMs, then proof exercises, then a summary per Sous-partie, in order', () => {
    const kinds = buildSteps(parts, 'all').map((s) => (s.kind === 'qcm' ? s.ex.id : s.kind === 'problem' ? s.pb.id : `end:${s.para.id}`));
    assert.deepEqual(kinds, ['q1', 'q2', 'm1', 'end:s1', 'q3', 'end:s2', 'q4', 'q5', 'q6', 'end:s3']);
  });
  test('one Partie / one Sous-partie', () => {
    assert.equal(buildSteps(parts, partieScope('p2')).length, 4);
    assert.deepEqual(buildSteps(parts, spScope('p1', 's2')).map((s) => s.kind), ['qcm', 'summary']);
  });
  test('Refaire: same questions, shuffled deterministically by the seed', () => {
    const a = buildSteps(parts, partieScope('p2'), 'seed-1').map(stepKey);
    const b = buildSteps(parts, partieScope('p2'), 'seed-1').map(stepKey);
    assert.deepEqual(a, b);
    assert.deepEqual(a.slice().sort(), buildSteps(parts, partieScope('p2')).map(stepKey).sort());
  });
  test('mixed devoir test: count QCMs from all parts + a final summary', () => {
    const steps = buildMixedSteps(parts, 4, 'x');
    assert.equal(steps.length, 5);
    assert.ok(steps.slice(0, 4).every((s) => s.kind === 'qcm'));
    assert.ok(steps[4].final);
    assert.equal(buildMixedSteps(parts, 99, 'x').length, 7);
  });
});

describe('training: session (Passer, score, Reprendre)', () => {
  test('first answer counts, skip counts as skipped, score per Sous-partie', () => {
    const steps = buildSteps(parts, partieScope('p1'));
    const s = newSession(partieScope('p1'));
    recordAnswer(s, steps[0], 'ok'); recordAnswer(s, steps[0], 'ko'); advance(s, steps);
    recordAnswer(s, steps[1], 'skip'); advance(s, steps);
    recordAnswer(s, steps[2], 'seen'); advance(s, steps);
    assert.deepEqual(scoreFor(s, steps, 3), { ok: 1, ko: 0, skipped: 1, total: 2 });
    advance(s, steps); recordAnswer(s, steps[4], 'ko'); advance(s, steps);
    assert.deepEqual(scoreFor(s, steps, 5), { ok: 0, ko: 1, skipped: 0, total: 1 });
    advance(s, steps);
    assert.ok(isFinished(s, steps));
  });
  test('counter ignores summaries; resume falls back to 0 when content changed', () => {
    const steps = buildSteps(parts, 'all');
    assert.deepEqual(questionCounter(steps, 0), { current: 1, total: 7 });
    assert.deepEqual(questionCounter(steps, 4), { current: 4, total: 7 });
    assert.equal(resumeCursor({ cursor: 4 }, steps), 4);
    assert.equal(resumeCursor({ cursor: 40 }, steps), 0);
    assert.equal(resumeCursor(null, steps), 0);
  });
});

describe('training: progress on the device', () => {
  const chK = chapterKey('sm', '1bac', 'maths', 'ens');
  test('done mark + last score per Sous-partie, Partie status', () => {
    const p = emptyProgress();
    recordPractice(p, spKey(chK, 'p1', 's1'), { ok: 2, ko: 0, skipped: 0, total: 2 });
    let st = partieStatus(p, chK, 'p1', parts[0].lesson);
    assert.deepEqual([st.done, st.total, st.complete, st.ok, st.asked], [1, 2, false, 2, 2]);
    assert.equal(partieStatus(emptyProgress(), chK, 'p2', parts[1].lesson).total, 1);
    recordPractice(p, spKey(chK, 'p1', 's2'), { ok: 0, ko: 1, skipped: 0, total: 1 });
    st = partieStatus(p, chK, 'p1', parts[0].lesson);
    assert.ok(st.complete);
  });
  test('sessions are saved for « Reprendre » and cleared at the end', () => {
    const p = emptyProgress();
    const key = sessionKey(chK, 'all');
    saveSession(p, key, { scope: 'all', seed: null, cursor: 3, results: { a: 'ok' } }, { href: '#/x', title: 'T' });
    assert.equal(p.sessions[key].cursor, 3);
    assert.equal(p.lastPractice.href, '#/x');
    saveSession(p, key, null);
    assert.equal(p.sessions[key], undefined);
  });
});

describe('contrôle: demo code only', () => {
  test('only the public demo code is accepted', () => {
    assert.equal(DEMO_CODE, 'DEMO');
    assert.ok(isDemoCode('demo'));
    assert.ok(isDemoCode(' D E M O '));
    assert.ok(!isDemoCode('1234'));
    assert.ok(!isDemoCode(''));
  });
});

import { validateDevoirs, sortDevoirs, parsePrelim, todayStr } from '../src/lib/devoirs.js';
import { correctionFileProblem } from '../src/lib/resources.js';

describe('devoirs: préparer le devoir / le devoir maison', () => {
  const known = { chapters: new Set(['sm/1bac/maths/ens']), sousParties: new Set(['sm/1bac/maths/ens/p1#s1']), resourceIds: new Set(['dm-1']) };
  const base = { filiere: 'sm', niveau: '1bac', matiere: 'maths', date: '2026-12-15' };
  const cat = (items) => ({ schema: 'mcf-devoirs/1', items });
  test('valid devoir and devoir maison', () => {
    assert.deepEqual(validateDevoirs(cat([
      { id: 'd1', type: 'devoir', title: 'DS 1', chapters: ['ens'], count: 10, ...base },
      { id: 'd2', type: 'devoir-maison', title: 'DM 1', preliminary: ['ens/p1#s1'], resource: 'dm-1', demo: true, ...base },
    ]), known), []);
  });
  test('unknown chapter / sous-partie / resource, bad count, bad reference', () => {
    const e = validateDevoirs(cat([
      { id: 'd1', type: 'devoir', title: 'DS', chapters: ['autre'], count: 0, ...base },
      { id: 'd2', type: 'devoir-maison', title: 'DM', preliminary: ['ens/p1#s9', 'mauvais'], resource: 'x', ...base },
    ]), known).join('\n');
    ['chapitre d\'entraînement inconnu', 'count', 'sous-partie inconnue', 'doit être « chapitre/partie#sous-partie »', 'resource « x »'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('upcoming first, then past; references parse; local date', () => {
    const sorted = sortDevoirs([{ id: 'a', date: '2026-12-01' }, { id: 'b', date: '2026-12-20' }, { id: 'c', date: '2026-12-10' }], '2026-12-05');
    assert.deepEqual(sorted.map((d) => d.id), ['c', 'b', 'a']);
    assert.deepEqual(parsePrelim('ens/p1#s1'), { chapter: 'ens', lessonId: 'p1', paraId: 's1' });
    assert.equal(todayStr(new Date(2026, 0, 5)), '2026-01-05');
  });
});

describe('resources: a correction is never committed before its date', () => {
  const dm = { correction: { availableFrom: '2026-12-21', file: 'files/1bac/c.pdf' } };
  test('file present before the date → too_early (CI fails)', () => {
    assert.equal(correctionFileProblem(dm, true, '2026-12-02'), 'too_early');
    assert.equal(correctionFileProblem(dm, false, '2026-12-02'), null);
  });
  test('on / after the date: present is fine, absent is a reminder', () => {
    assert.equal(correctionFileProblem(dm, true, '2026-12-21'), null);
    assert.equal(correctionFileProblem(dm, false, '2026-12-22'), 'missing');
    assert.equal(correctionFileProblem({ correction: { availableFrom: '2026-12-21', url: 'https://x' } }, false, '2026-12-02'), null);
  });
});
