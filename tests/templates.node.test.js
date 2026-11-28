// Node-only tests (read files from disk): the import templates must always be valid,
// and the import/review queue logic must catch the usual mistakes.
import { readFileSync } from 'node:fs';
import { describe, test, assert } from './harness.js';
import { parseImportText, validateDraft } from '../src/lib/questionImport.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const skills = JSON.parse(read('practice-bank/skills.json')).skills.map((s) => s.id);

describe('import templates', () => {
  test('CSV template: 1 question with a 3-item mini-bank, no error', () => {
    const qs = parseImportText(read('templates/questions-template.csv'), 'questions-template.csv');
    assert.equal(qs.length, 1);
    assert.equal(qs[0].miniBank.length, 3);
    const { errors } = validateDraft(qs[0], { skills });
    assert.deepEqual(errors, []);
  });
  test('JSON template: valid, mini-bank size matches difficulty', () => {
    const qs = parseImportText(read('templates/questions-example.json'), 'questions-example.json');
    const { errors, warnings } = validateDraft(qs[0], { skills });
    assert.deepEqual(errors, []);
    assert.ok(!warnings.some((w) => w.startsWith('minibank_size')));
  });
  test('review queue report: wrong option count, bad key, broken mini-bank, orphan child', () => {
    const csv = 'id;skill;difficulty;points;text;option_a;option_b;answer;explanation;parent\n'
      + 'x;derivation;easy;1;Énoncé $x$;$1$;$2$;c;Étape;\n'
      + 'x-1;derivation;easy;1;;$1$;$2$;a;Étape;x\n'
      + 'y-1;derivation;easy;1;Texte;$1$;$2$;a;Étape;nope\n';
    const qs = parseImportText(csv, 'bad.csv');
    const r = validateDraft(qs[0], { skills });
    ['options_count:2/6', 'answer_not_in_options', 'minibank[1]:text_missing'].forEach((c) => assert.ok(r.errors.includes(c), `${c} in ${r.errors}`));
    assert.ok(r.warnings.includes('minibank_size:1/3'));
    assert.ok(validateDraft(qs[1], { skills }).errors.includes('minibank_parent_unknown:nope'));
  });
});
