import { describe, test, assert } from './harness.js';
import { validatePaper, paperStats } from '../src/lib/courses.js';

const q = (id) => ({
  id, capacites: ['2bac.suites.c3'], difficulty: 'easy', question: 'Q ?',
  options: 'abcdef'.split('').map((o, i) => ({ id: o, text: `$${i}$` })),
  answer: 'a', hint: 'H', correction: ['C'],
});
const paper = (over = {}) => ({
  schema: 'mcf-sujet/1', id: 'type-bac-1', filiere: 'sm', niveau: '2bac', matiere: 'maths', year: 2026, language: 'fr', title: 'Sujet',
  exercises: [{ id: 'ex1', number: 1, title: 'Suites', points: 4, statement: [{ type: 'text', text: 'Soit $u_n$.' }], questions: [q('ex1-q1'), q('ex1-q2')] }],
  ...over,
});

describe('bac-style papers', () => {
  test('a correct paper has no error; stats', () => {
    assert.deepEqual(validatePaper(paper(), { id: 'type-bac-1', year: 2026 }), []);
    assert.deepEqual(paperStats(paper()), { exercises: 1, questions: 2, points: 4 });
  });
  test('QCM rules apply inside papers (6 choices, hint, correction)', () => {
    const bad = paper();
    bad.exercises[0].questions[0].options.pop();
    bad.exercises[0].questions[1].hint = '';
    const e = validatePaper(bad).join('\n');
    ['exactement 6 choix', 'hint'].forEach((s) => assert.ok(e.includes(s), s));
  });
  test('id/year must match the catalogue; exercise numbering; duplicate question ids', () => {
    const bad = paper({ year: 2025 });
    bad.exercises.push({ id: 'ex2', number: 3, title: 'B', questions: [q('ex1-q1')] });
    const e = validatePaper(bad, { year: 2026 }).join('\n');
    ['year', 'number doit être 2', 'id en double'].forEach((s) => assert.ok(e.includes(s), s));
  });
});
