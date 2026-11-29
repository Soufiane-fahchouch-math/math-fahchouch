// Node only: the real courses/ folder and the template must always be valid.
import { readFileSync } from 'node:fs';
import { describe, test, assert } from './harness.js';
import { validateLesson, validatePaper } from '../src/lib/courses.js';
import { validateCoursesTree } from '../tools/validate-courses.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

describe('courses folder', () => {
  test('the whole courses/ tree is valid (catalog → index → lessons → fiches)', () => {
    const { errors, counts } = validateCoursesTree();
    assert.deepEqual(errors, []);
    assert.ok(counts.matieres >= 2, 'Maths 1BAC SM and 2BAC SM expected');
    assert.ok(counts.lessons >= 1 && counts.exercises >= 1);
  });
  test('the lesson template is valid', () => {
    assert.deepEqual(validateLesson(read('templates/lesson-template.json')), []);
  });
  test('the bac-style paper template is valid', () => {
    assert.deepEqual(validatePaper(read('templates/sujet-template.json')), []);
  });
  test('the demo bac-style paper is published as own work (never an official paper)', () => {
    const cat = read('courses/examens/catalog.json');
    cat.exams.filter((e) => e.published).forEach((e) => assert.ok(['own-work', 'permission', 'public-domain'].includes(e.license.status), e.id));
  });
  test('the JSON Schema for the agent agrees with the validator (6 options, required fields)', () => {
    const schema = read('courses/schema/lesson.schema.json');
    const ex = schema.$defs.exercise;
    assert.equal(ex.properties.options.minItems, 6);
    assert.equal(ex.properties.options.maxItems, 6);
    ['id', 'difficulty', 'question', 'options', 'answer', 'hint', 'correction'].forEach((k) => assert.ok(ex.required.includes(k), k));
    assert.equal(schema.properties.schema.const, 'mcf-lesson/1');
  });
});
