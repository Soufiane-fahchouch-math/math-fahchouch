import { describe, test, assert } from './harness.js';
import { scoreAttempt, gradeAnswer, roundTo, IDK } from '../src/lib/scoring.js';
import { SETTINGS } from '../src/config/settings.js';

const Q = (id, answer, points = 2.5, extra = {}) => ({ id, answer, points, ...extra });
const eight = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'].map((id) => Q(id, 'a'));

describe('scoring', () => {
  test('default penalty is 0.25 (config)', () => {
    assert.equal(SETTINGS.exam.defaultPenalty, 0.25);
  });

  test('all correct = 20', () => {
    const answers = Object.fromEntries(eight.map((q) => [q.id, 'a']));
    const r = scoreAttempt({ questions: eight, answers });
    assert.equal(r.score, 20);
    assert.equal(r.correct, 8);
    assert.equal(r.wrong, 0);
    assert.equal(r.skipped, 0);
  });

  test('"Je ne sais pas" gives 0 and no penalty', () => {
    const r = scoreAttempt({ questions: eight, answers: { q1: 'a', q2: IDK } });
    assert.equal(r.raw, 2.5);
    assert.equal(r.score, 2.5);
    assert.equal(r.skipped, 7);
  });

  test('wrong answer costs penalty × points', () => {
    // 5 correct (12.5) + 1 wrong (−0.625) + 2 idk → 11.875 / 20
    const answers = { q1: 'a', q2: 'a', q3: 'a', q4: 'a', q5: 'a', q6: 'b', q7: IDK };
    const r = scoreAttempt({ questions: eight, answers });
    assert.close(r.raw, 11.875);
    assert.equal(r.score, 11.88); // rounded to 2 decimals
    assert.equal(r.wrong, 1);
  });

  test('score is floored at 0', () => {
    const answers = Object.fromEntries(eight.map((q) => [q.id, 'b']));
    const r = scoreAttempt({ questions: eight, answers });
    assert.ok(r.raw < 0);
    assert.equal(r.score, 0);
  });

  test('configurable penalty (0 and 0.5)', () => {
    const answers = { q1: 'a', q2: 'b' };
    assert.equal(scoreAttempt({ questions: eight, answers, penalty: 0 }).score, 2.5);
    assert.equal(scoreAttempt({ questions: eight, answers, penalty: 0.5 }).score, 1.25);
  });

  test('different points per question, rescaled to /20', () => {
    const qs = [Q('x', 'a', 1), Q('y', 'a', 3)];
    assert.equal(scoreAttempt({ questions: qs, answers: { y: 'a' } }).score, 15);
    assert.equal(scoreAttempt({ questions: qs, answers: { x: 'a' } }).score, 5);
  });

  test('rounding to 2 decimals (1/3 of 20)', () => {
    const qs = [Q('x', 'a', 1), Q('y', 'a', 1), Q('z', 'a', 1)];
    assert.equal(scoreAttempt({ questions: qs, answers: { x: 'a' }, penalty: 0 }).score, 6.67);
  });

  test('roundTo handles float traps', () => {
    assert.equal(roundTo(2.675, 2), 2.68);
    assert.equal(roundTo(1.005, 2), 1.01);
    assert.equal(roundTo(11.875, 2), 11.88);
  });

  test('cancelled question does not count', () => {
    const qs = eight.map((q) => (q.id === 'q8' ? { ...q, cancelled: true } : q));
    const answers = Object.fromEntries(qs.slice(0, 7).map((q) => [q.id, 'a']));
    const r = scoreAttempt({ questions: qs, answers });
    assert.equal(r.score, 20);
    assert.equal(r.total, 7);
    assert.equal(r.cancelled, 1);
  });

  test('blank and idk are both "skipped"', () => {
    assert.equal(gradeAnswer(null, 'a').status, 'blank');
    assert.equal(gradeAnswer(IDK, 'a').status, 'idk');
    assert.equal(gradeAnswer('a', 'a', 2).points, 2);
    assert.equal(gradeAnswer('c', 'a', 2, 0.25).points, -0.5);
  });

  test('invalid inputs are refused', () => {
    assert.throws(() => scoreAttempt({ questions: eight, penalty: 2 }));
    assert.throws(() => scoreAttempt({ questions: [Q('x', 'a', 0)] }));
    assert.throws(() => scoreAttempt({ questions: null }));
  });

  test('all questions cancelled → 0 (no division by zero)', () => {
    const r = scoreAttempt({ questions: [Q('x', 'a', 1, { cancelled: true })], answers: { x: 'a' } });
    assert.equal(r.score, 0);
    assert.equal(r.max, 0);
  });
});
