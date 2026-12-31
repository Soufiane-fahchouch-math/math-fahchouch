import { describe, test, assert } from './harness.js';
import { shuffle, shuffleExam, hashSeed, createRng } from '../src/lib/shuffle.js';
import { windowStatus, canStart, computeEndsAt, clockOffset, remainingMs, acceptsAnswers, isExpired, timerLevel, formatDuration } from '../src/lib/timer.js';
import { initialLeaveState, leaveReducer, syncLeave } from '../src/lib/leaveTab.js';
import { miniBankSize, isMastered, masteryProgress, orderByDifficulty, buildPracticeSet } from '../src/lib/mastery.js';
import { rescoreAttempts, applyChanges } from '../src/lib/rescoring.js';
import { encouragementKey } from '../src/lib/encouragement.js';
import { mailHref, mailProps } from '../src/lib/mail.js';

const MIN = 60_000;

describe('shuffle', () => {
  const list = Array.from({ length: 20 }, (_, i) => i);

  test('same seed → same order', () => {
    assert.deepEqual(shuffle(list, 'abc'), shuffle(list, 'abc'));
  });
  test('different seeds → (almost surely) different order', () => {
    assert.notEqual(shuffle(list, 'abc').join(), shuffle(list, 'xyz').join());
  });
  test('is a permutation and does not modify input', () => {
    const copy = list.slice();
    const out = shuffle(list, 's');
    assert.deepEqual(list, copy);
    assert.deepEqual(out.slice().sort((a, b) => a - b), list);
  });
  test('hash and rng are deterministic', () => {
    assert.equal(hashSeed('seed'), hashSeed('seed'));
    const a = createRng('k'); const b = createRng('k');
    assert.equal(a(), b());
  });
  test('shuffleExam shuffles questions and options, keeps content', () => {
    const qs = Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, options: 'abcdef'.split('').map((id) => ({ id })) }));
    const out = shuffleExam(qs, 'attempt-1');
    assert.deepEqual(out, shuffleExam(qs, 'attempt-1'));
    assert.deepEqual(out.map((q) => q.id).sort(), qs.map((q) => q.id).sort());
    out.forEach((q) => assert.deepEqual(q.options.map((o) => o.id).sort(), ['a', 'b', 'c', 'd', 'e', 'f']));
    // option order of a question does not depend on the question order
    const q3a = out.find((q) => q.id === 'q3').options.map((o) => o.id).join();
    const q3b = shuffleExam([qs[3]], 'attempt-1')[0].options.map((o) => o.id).join();
    assert.equal(q3a, q3b);
  });
  test('roughly uniform (each position reached)', () => {
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 400; i++) counts[shuffle([0, 1, 2, 3], `s${i}`).indexOf(0)]++;
    counts.forEach((c) => assert.ok(c > 60, `position count too low: ${counts}`));
  });
});

describe('timer', () => {
  const opensAt = Date.UTC(2026, 0, 10, 14, 0);
  const closesAt = opensAt + 120 * MIN;

  test('window status and late-entry rule (default 5 min)', () => {
    assert.equal(windowStatus({ now: opensAt - 1, opensAt, closesAt }), 'not_open');
    assert.equal(windowStatus({ now: opensAt, opensAt, closesAt }), 'open');
    assert.equal(windowStatus({ now: opensAt + 5 * MIN, opensAt, closesAt }), 'open');
    assert.equal(windowStatus({ now: opensAt + 5 * MIN + 1, opensAt, closesAt }), 'late');
    assert.equal(windowStatus({ now: closesAt, opensAt, closesAt }), 'closed');
    assert.deepEqual(canStart({ now: opensAt + 10 * MIN, opensAt, closesAt, lateEntryMinutes: 15 }), { ok: true });
    assert.deepEqual(canStart({ now: opensAt + 10 * MIN, opensAt, closesAt }), { ok: false, reason: 'late' });
  });

  test('individual countdown capped by window end', () => {
    assert.equal(computeEndsAt({ startedAt: opensAt, durationMinutes: 30, closesAt }), opensAt + 30 * MIN);
    const lateStart = closesAt - 10 * MIN;
    assert.equal(computeEndsAt({ startedAt: lateStart, durationMinutes: 30, closesAt }), closesAt);
  });

  test('extra time is added after the cap', () => {
    assert.equal(computeEndsAt({ startedAt: closesAt - 10 * MIN, durationMinutes: 30, closesAt, extraSeconds: 600 }), closesAt + 10 * MIN);
  });

  test('server clock offset (client late by 5 s)', () => {
    const off = clockOffset({ serverNow: 10_000 + 5_000 + 100, requestSentAt: 10_000, responseReceivedAt: 10_200 });
    assert.equal(off, 5_000);
    assert.equal(remainingMs({ endsAt: 60_000, clientNow: 50_000, offset: 5_000 }), 5_000);
    assert.equal(remainingMs({ endsAt: 60_000, clientNow: 70_000, offset: 0 }), 0);
  });

  test('grace period (default 30 s)', () => {
    const endsAt = 1_000_000;
    assert.ok(acceptsAnswers({ now: endsAt + 30_000, endsAt }));
    assert.ok(!acceptsAnswers({ now: endsAt + 30_001, endsAt }));
    assert.ok(isExpired({ now: endsAt + 31_000, endsAt }));
  });

  test('timer level and formatting', () => {
    assert.equal(timerLevel(10 * MIN), 'normal');
    assert.equal(timerLevel(4 * MIN), 'warning');
    assert.equal(timerLevel(30_000), 'danger');
    assert.equal(formatDuration(0), '00:00');
    assert.equal(formatDuration(400), '00:01');
    assert.equal(formatDuration(65_000), '01:05');
    assert.equal(formatDuration(3_725_000), '1:02:05');
  });
});

describe('leave-tab rule', () => {
  test('1st leave = warning, 2nd = close', () => {
    let s = initialLeaveState();
    let r = leaveReducer(s, { type: 'leave', at: 0 });
    assert.equal(r.effect, 'warn'); assert.equal(r.state.status, 'warned');
    r = leaveReducer(r.state, { type: 'leave', at: 10_000 });
    assert.equal(r.effect, 'close'); assert.equal(r.state.status, 'closed');
    r = leaveReducer(r.state, { type: 'leave', at: 20_000 });
    assert.equal(r.effect, 'none');
  });
  test('two events for the same leave count once', () => {
    let r = leaveReducer(initialLeaveState(), { type: 'leave', at: 0 });
    r = leaveReducer(r.state, { type: 'leave', at: 300 });
    assert.equal(r.effect, 'none');
    assert.equal(r.state.count, 1);
  });
  test('server count wins', () => {
    const s = syncLeave(initialLeaveState(), 2);
    assert.equal(s.status, 'closed');
    assert.equal(syncLeave({ count: 1, status: 'warned', lastAt: 0 }, 0).count, 1);
  });
});

describe('practice & mastery', () => {
  test('mini-bank sizes: easy 3, medium 4, hard 5', () => {
    assert.equal(miniBankSize('easy'), 3);
    assert.equal(miniBankSize('medium'), 4);
    assert.equal(miniBankSize('hard'), 5);
    assert.throws(() => miniBankSize('expert'));
  });
  test('mastered when 2 of the last 3 are correct', () => {
    assert.ok(!isMastered([]));
    assert.ok(!isMastered([true]));
    assert.ok(isMastered([true, true]));
    assert.ok(isMastered([true, false, true]));
    assert.ok(!isMastered([true, true, false, false, true]));
    assert.ok(isMastered([false, false, true, false, true]));
    assert.equal(masteryProgress([false, true]).remaining, 1);
  });
  test('order easy → hard, stable', () => {
    const items = [{ id: 1, difficulty: 'hard' }, { id: 2, difficulty: 'easy' }, { id: 3, difficulty: 'medium' }, { id: 4, difficulty: 'easy' }];
    assert.deepEqual(orderByDifficulty(items).map((i) => i.id), [2, 4, 3, 1]);
  });
  test('practice set trims each mini-bank to its size and removes duplicates', () => {
    const mk = (p, n, d) => Array.from({ length: n }, (_, i) => ({ id: `${p}${i}`, difficulty: d }));
    const set = buildPracticeSet([
      { difficulty: 'easy', miniBank: mk('e', 6, 'easy') },
      { difficulty: 'hard', miniBank: [...mk('h', 5, 'hard'), { id: 'e0', difficulty: 'easy' }] },
    ]);
    assert.equal(set.length, 3 + 5);
    assert.equal(set[0].difficulty, 'easy');
    assert.equal(set[set.length - 1].difficulty, 'hard');
  });
});

describe('rescoring', () => {
  const questions = [
    { id: 'q1', answer: 'a', points: 5, options: [{ id: 'a' }, { id: 'b' }] },
    { id: 'q2', answer: 'a', points: 5, options: [{ id: 'a' }, { id: 'b' }] },
  ];
  const attempts = [
    { id: 'A', answers: { q1: 'a', q2: 'b' } }, // 5 − 1.25 = 3.75 /10 → 7.5
    { id: 'B', answers: { q1: 'a', q2: 'a' } }, // 20
  ];

  test('cancel a question: scores recalculated on remaining questions', () => {
    const { results } = rescoreAttempts({ questions, attempts, penalty: 0.25, changes: { cancel: ['q2'] } });
    assert.equal(results[0].before, 7.5);
    assert.equal(results[0].after, 20);
    assert.equal(results[0].delta, 12.5);
    assert.equal(results[1].after, 20);
  });
  test('change the key: wrong becomes right and vice versa', () => {
    const { results, questions: q2 } = rescoreAttempts({ questions, attempts, penalty: 0.25, changes: { keyChanges: { q2: 'b' } } });
    assert.equal(q2[1].answer, 'b');
    assert.equal(results[0].after, 20);
    assert.equal(results[1].after, 7.5);
  });
  test('unknown question or option is refused', () => {
    assert.throws(() => applyChanges(questions, { cancel: ['zz'] }));
    assert.throws(() => applyChanges(questions, { keyChanges: { q1: 'f' } }));
  });
  test('restore a cancelled question', () => {
    const cancelled = applyChanges(questions, { cancel: ['q1'] });
    assert.equal(applyChanges(cancelled, { restore: ['q1'] })[0].cancelled, false);
  });
});

describe('encouragement', () => {
  test('thresholds from config', () => {
    assert.equal(encouragementKey(20), 'outstanding');
    assert.equal(encouragementKey(16.5), 'excellent');
    assert.equal(encouragementKey(10), 'passed');
    assert.equal(encouragementKey(9.99), 'almost');
    assert.equal(encouragementKey(0), 'keepGoing');
  });
});

describe('mail links', () => {
  test('computer: Gmail website, new tab, subject encoded', () => {
    const p = mailProps('prof@example.org', 'Erreur à vérifier — Q1 & Q2', true);
    const u = new URL(p.href);
    assert.equal(u.origin, 'https://mail.google.com');
    assert.equal(u.searchParams.get('to'), 'prof@example.org');
    assert.equal(u.searchParams.get('su'), 'Erreur à vérifier — Q1 & Q2');
    assert.equal(p.target, '_blank');
  });
  test('phone: mail app', () => {
    assert.equal(mailHref('prof@example.org', 'a b', false), 'mailto:prof@example.org?subject=a%20b');
    assert.equal(mailHref('prof@example.org'), 'mailto:prof@example.org');
    assert.equal(mailProps('prof@example.org', '', false).target, undefined);
  });
});
