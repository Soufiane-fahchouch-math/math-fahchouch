import { describe, test, assert } from './harness.js';
import { toCsv, escapeCell } from '../src/lib/csv.js';
import { createAnswerQueue, mergeQueue, partitionQueue } from '../src/lib/offlineQueue.js';
import { classAverage, questionStats, mostMissed, misconceptionCounts, suspiciousSignals } from '../src/lib/stats.js';
import { parseCsv, csvRowToQuestion, validateQuestion, mathIsBalanced } from '../src/lib/questionImport.js';
import { splitMath } from '../src/ui/math.js';
import { translate, interpolate } from '../src/i18n/i18n.js';
import { LOCALES } from '../src/i18n/locales/index.js';
import { SETTINGS } from '../src/config/settings.js';
import { API_METHODS } from '../src/api/contract.js';
import { createSupabaseApi } from '../src/api/supabase.js';

describe('csv export', () => {
  test('French Excel format with BOM and ";"', () => {
    const csv = toCsv([{ name: 'Élève; "A"', score: 12.5 }], [{ key: 'name', label: 'Nom' }, { key: 'score', label: 'Note' }]);
    assert.ok(csv.startsWith('﻿'));
    assert.equal(csv.slice(1), 'Nom;Note\r\n"Élève; ""A""";12,5');
  });
  test('formula injection is neutralised', () => {
    assert.equal(escapeCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
    assert.equal(escapeCell('-2+3'), "'-2+3");
    assert.equal(escapeCell(-2), '-2');
  });
});

describe('offline answer queue', () => {
  const memoryStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

  test('keeps only the latest choice per question', () => {
    let q = mergeQueue([], { attemptId: 'A', questionId: 'q1', value: 'a', clientAt: 1 });
    q = mergeQueue(q, { attemptId: 'A', questionId: 'q1', value: 'b', clientAt: 2 });
    q = mergeQueue(q, { attemptId: 'A', questionId: 'q1', value: 'c', clientAt: 0 }); // late old event
    assert.equal(q.length, 1);
    assert.equal(q[0].value, 'b');
  });

  test('answers after the timer (+grace) are dropped', () => {
    const items = [{ attemptId: 'A', questionId: 'q1', clientAt: 100 }, { attemptId: 'A', questionId: 'q2', clientAt: 40_000 }];
    const { sendable, expired } = partitionQueue(items, { serverNow: 200, endsAt: 1_000, graceSeconds: 30 });
    assert.equal(sendable.length, 1);
    assert.equal(expired.length, 1);
    assert.equal(partitionQueue(items, { serverNow: 99_000, endsAt: 1_000, graceSeconds: 30 }).sendable.length, 0);
  });

  test('flush stops on network error and resumes later', async () => {
    const queue = createAnswerQueue({ storage: memoryStorage() });
    queue.enqueue({ attemptId: 'A', questionId: 'q1', value: 'a', clientAt: 1 });
    queue.enqueue({ attemptId: 'A', questionId: 'q2', value: 'b', clientAt: 2 });
    const timing = { serverNow: 10, endsAt: 1_000_000, graceSeconds: 30 };
    const offline = async () => { const e = new Error('offline'); e.code = 'network'; throw e; };
    let r = await queue.flush('A', offline, timing);
    assert.equal(r.remaining, 2);
    const sent = [];
    r = await queue.flush('A', async (item) => { sent.push(item.questionId); }, timing);
    assert.equal(r.sent, 2);
    assert.deepEqual(sent, ['q1', 'q2']);
    assert.equal(queue.pending('A').length, 0);
  });

  test('item refused by the server is dropped, not retried forever', async () => {
    const queue = createAnswerQueue();
    queue.enqueue({ attemptId: 'A', questionId: 'q1', value: 'a', clientAt: 1 });
    const r = await queue.flush('A', async () => { const e = new Error('closed'); e.code = 'closed'; throw e; }, { serverNow: 0, endsAt: 10_000, graceSeconds: 30 });
    assert.equal(r.dropped, 1);
    assert.equal(r.remaining, 0);
  });
});

describe('class stats & signals', () => {
  const questions = [
    { id: 'q1', answer: 'a', misconceptions: { b: 'Erreur de signe' } },
    { id: 'q2', answer: 'a', misconceptions: {} },
    { id: 'q3', answer: 'a', misconceptions: {} },
  ];
  const attempts = [
    { id: 'A', answers: { q1: 'b', q2: 'b', q3: 'b' }, startedAt: 0, submittedAt: 60_000, submitReason: 'manual' },
    { id: 'B', answers: { q1: 'b', q2: 'b', q3: 'b' }, startedAt: 0, submittedAt: 25 * 60_000, submitReason: 'manual' },
    { id: 'C', answers: { q1: 'a', q2: 'idk', q3: null }, startedAt: 0, submittedAt: 25 * 60_000, submitReason: 'timeout' },
  ];
  test('average', () => {
    assert.equal(classAverage([10, 12, 14.5]), 12.17);
    assert.equal(classAverage([]), null);
  });
  test('per-question rates and most missed', () => {
    const s = questionStats(questions, attempts);
    assert.close(s[0].wrongRate, 0.6667);
    assert.close(s[1].idkRate, 0.3333);
    assert.equal(mostMissed(questions, attempts, 1)[0].missRate, 1);
  });
  test('misconception counts', () => {
    assert.deepEqual(misconceptionCounts(questions, attempts), [{ questionId: 'q1', optionId: 'b', note: 'Erreur de signe', count: 2 }]);
  });
  test('suspicious: very fast + identical wrong answers', () => {
    const sig = suspiciousSignals(attempts, questions, { durationMinutes: 30 });
    assert.ok(sig.some((s) => s.type === 'fast' && s.attemptIds[0] === 'A'));
    assert.ok(sig.some((s) => s.type === 'sameWrong' && s.count === 3));
  });
});

describe('question import', () => {
  const csv = '﻿id;skill;difficulty;points;text;option_a;option_b;option_c;option_d;option_e;option_f;answer;misconception_b;explanation\n'
    + 'x1;derivation;easy;2,5;"Dérivée de $x^2$ ; facile";$2x$;$x$;$2$;$x^2$;$2x^2$;$0$;a;Oubli de l\'exposant;Étape 1 | Étape 2\n';

  test('CSV parsing (quotes, ";" inside a cell, BOM)', () => {
    const rows = parseCsv(csv);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].text, 'Dérivée de $x^2$ ; facile');
  });
  test('row → question → valid', () => {
    const q = csvRowToQuestion(parseCsv(csv)[0]);
    assert.equal(q.points, 2.5);
    assert.equal(q.options.length, 6);
    assert.deepEqual(q.explanation, ['Étape 1', 'Étape 2']);
    assert.deepEqual(validateQuestion(q, { skills: ['derivation'] }), []);
  });
  test('detects common mistakes', () => {
    const q = csvRowToQuestion(parseCsv(csv)[0]);
    const bad = { ...q, answer: 'z', options: q.options.slice(0, 5), text: 'Soit $f(x' };
    const errors = validateQuestion(bad, { skills: ['limites'] });
    ['answer_not_in_options', 'options_count:5/6', 'text_math_unbalanced', 'skill_unknown:derivation']
      .forEach((code) => assert.ok(errors.includes(code), `missing ${code} in ${errors}`));
    const bad2 = { ...q, misconceptions: { a: 'note on the right answer' }, difficulty: 'expert', explanation: [] };
    const errors2 = validateQuestion(bad2);
    ['misconception_on_correct_option', 'difficulty_invalid', 'explanation_missing']
      .forEach((code) => assert.ok(errors2.includes(code), `missing ${code} in ${errors2}`));
  });
  test('math balance', () => {
    assert.ok(mathIsBalanced('Prix \\$5 et $x$'));
    assert.ok(!mathIsBalanced('$x'));
  });
});

describe('math splitting', () => {
  test('inline, display and escaped dollars', () => {
    assert.deepEqual(splitMath('a $x$ b $$y$$ c \\$'), [
      { type: 'text', value: 'a ' }, { type: 'inline', value: 'x' }, { type: 'text', value: ' b ' },
      { type: 'display', value: 'y' }, { type: 'text', value: ' c $' },
    ]);
  });
});

describe('i18n', () => {
  const flatKeys = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

  test('French and English have exactly the same keys', () => {
    const fr = new Set(flatKeys(LOCALES.fr)); const en = new Set(flatKeys(LOCALES.en));
    const missingEn = [...fr].filter((k) => !en.has(k));
    const missingFr = [...en].filter((k) => !fr.has(k));
    assert.deepEqual(missingEn, [], `missing in en: ${missingEn}`);
    assert.deepEqual(missingFr, [], `missing in fr: ${missingFr}`);
  });
  test('every encouragement threshold has a message in each language', () => {
    for (const lang of Object.keys(LOCALES)) {
      SETTINGS.encouragement.forEach(({ key }) => assert.ok(typeof LOCALES[lang].encouragement[key] === 'string', `${lang}.${key}`));
    }
  });
  test('fallback and interpolation', () => {
    assert.equal(interpolate('Bonjour {name}', { name: 'Sara' }), 'Bonjour Sara');
    assert.equal(translate(LOCALES, 'en', 'does.not.exist'), 'does.not.exist');
    assert.equal(translate(LOCALES, 'xx', 'common.close'), LOCALES.fr.common.close);
  });
  test('plurals follow the language rules (French: 0 is singular)', () => {
    assert.equal(translate(LOCALES, 'fr', 'exam.unansweredCount', { count: 0 }), LOCALES.fr.exam.unansweredCount_one.replace('{count}', '0'));
    assert.equal(translate(LOCALES, 'en', 'exam.unansweredCount', { count: 0 }), LOCALES.en.exam.unansweredCount_other.replace('{count}', '0'));
  });
  test('every locale declares a text direction (RTL-ready)', () => {
    Object.values(LOCALES).forEach((l) => assert.ok(['ltr', 'rtl'].includes(l.meta.dir)));
  });
});

describe('api contract', () => {
  test('the future Supabase implementation exposes every method of the contract', () => {
    const api = createSupabaseApi({ supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'public-anon' });
    API_METHODS.forEach((m) => assert.equal(typeof api[m], 'function', m));
  });
});

describe('question import: capacités', () => {
  const base = csvRowToQuestion(parseCsv('id;level;skill;capacites;difficulty;text;option_a;option_b;option_c;option_d;option_e;option_f;answer;explanation\n'
    + 'c1;1bac;derivation;1bac.derivation.c3 | 1bac.derivation.c4;easy;Q ?;$1$;$2$;$3$;$4$;$5$;$6$;a;E\n')[0]);
  test('CSV column "capacites" is split on "|"', () => {
    assert.deepEqual(base.capacites, ['1bac.derivation.c3', '1bac.derivation.c4']);
    assert.deepEqual(validateQuestion(base, { capacites: ['1bac.derivation.c3', '1bac.derivation.c4'] }), []);
  });
  test('optional, but checked when given', () => {
    assert.deepEqual(validateQuestion({ ...base, capacites: undefined }), []);
    const e = validateQuestion({ ...base, capacites: ['derivation', '2bac.ln.c1', '1bac.derivation.c99'] }, { capacites: ['1bac.derivation.c3'] });
    ['capacite_invalid:derivation', 'capacite_niveau:2bac.ln.c1', 'capacite_unknown:1bac.derivation.c99'].forEach((c) => assert.ok(e.includes(c), c));
  });
  test('every capacité error code has a French and English message', () => {
    ['capacites_not_list', 'capacite_invalid', 'capacite_niveau', 'capacite_unknown', 'capacite_duplicate', 'no_capacites'].forEach((k) => {
      assert.ok(JSON.stringify(LOCALES.fr).includes(`"${k}"`), `fr ${k}`);
      assert.ok(JSON.stringify(LOCALES.en).includes(`"${k}"`), `en ${k}`);
    });
  });
});
