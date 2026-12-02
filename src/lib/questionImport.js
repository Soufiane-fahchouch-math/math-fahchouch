// ─────────────────────────────────────────────────────────────
// QUESTION IMPORT (pure, tested): reads the CSV/JSON template from
// templates/ and checks every question before it is accepted.
// Guide: docs/GUIDE_IMPORT_QUESTIONS.md
// ─────────────────────────────────────────────────────────────
import { DIFFICULTIES } from './mastery.js';
import { SETTINGS } from '../config/settings.js';
import { splitMath } from '../ui/math.js';
import { CAPACITE_ID_RE, capaciteNiveau } from './programme.js';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** Minimal RFC-4180 CSV parser; detects ";" or "," from the header line. */
export function parseCsv(text) {
  const src = String(text).replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** One CSV row (template columns) → question object (same shape as the JSON template). */
export function csvRowToQuestion(row) {
  const options = LETTERS.filter((l) => row[`option_${l}`]).map((l) => ({ id: l, text: row[`option_${l}`] }));
  const misconceptions = {};
  LETTERS.forEach((l) => { if (row[`misconception_${l}`]) misconceptions[l] = row[`misconception_${l}`]; });
  return {
    id: row.id || undefined,
    level: row.level || undefined,
    skill: row.skill,
    capacites: row.capacites ? row.capacites.split('|').map((s) => s.trim()).filter(Boolean) : undefined,
    difficulty: row.difficulty,
    points: row.points ? Number(String(row.points).replace(',', '.')) : 1,
    language: row.language || 'fr',
    text: row.text,
    options,
    answer: (row.answer || '').toLowerCase(),
    misconceptions,
    explanation: row.explanation ? row.explanation.split('|').map((s) => s.trim()).filter(Boolean) : [],
    hint: row.hint || '',
    figure: row.figure_svg || null,
  };
}

/** Every math formula must be closed: the number of unescaped "$" is even. */
export function mathIsBalanced(text) {
  const dollars = String(text).replace(/\\\$/g, '').split('$').length - 1;
  return dollars % 2 === 0 && splitMath(text).every((seg) => seg.type === 'text' || seg.value.trim() !== '');
}

/**
 * @param {object} q
 * @param {{mode?:'exam'|'practice', skills?:string[], capacites?:Iterable<string>|Map<string,unknown>}} opts
 *   capacites — known capacité ids of the official programme (optional).
 * @returns {string[]} list of error codes with details ("" if valid)
 */
export function validateQuestion(q, { mode = 'exam', skills, capacites } = {}) {
  const errors = [];
  if (!q || typeof q !== 'object') return ['not_an_object'];
  if (!q.text || !String(q.text).trim()) errors.push('text_missing');
  else if (!mathIsBalanced(q.text)) errors.push('text_math_unbalanced');
  if (!q.skill) errors.push('skill_missing');
  else if (skills && !skills.includes(q.skill)) errors.push(`skill_unknown:${q.skill}`);
  errors.push(...capaciteErrors(q, capacites));
  if (!DIFFICULTIES.includes(q.difficulty)) errors.push('difficulty_invalid');
  if (!(Number(q.points) > 0)) errors.push('points_invalid');
  const opts = Array.isArray(q.options) ? q.options : [];
  const need = SETTINGS.exam.optionsPerQuestion;
  if (mode === 'exam' && opts.length !== need) errors.push(`options_count:${opts.length}/${need}`);
  if (mode === 'practice' && (opts.length < 2 || opts.length > need)) errors.push(`options_count:${opts.length}`);
  const ids = opts.map((o) => o.id);
  if (new Set(ids).size !== ids.length) errors.push('options_duplicate_id');
  opts.forEach((o) => {
    if (!o.text || !String(o.text).trim()) errors.push(`option_empty:${o.id}`);
    else if (!mathIsBalanced(o.text)) errors.push(`option_math_unbalanced:${o.id}`);
  });
  const texts = opts.map((o) => String(o.text).replace(/\s+/g, ''));
  if (new Set(texts).size !== texts.length) errors.push('options_duplicate_text');
  if (!ids.includes(q.answer)) errors.push('answer_not_in_options');
  for (const key of Object.keys(q.misconceptions || {})) {
    if (key === q.answer) errors.push('misconception_on_correct_option');
    if (!ids.includes(key)) errors.push(`misconception_unknown_option:${key}`);
  }
  if (!Array.isArray(q.explanation) || q.explanation.length === 0) errors.push('explanation_missing');
  return errors;
}

/**
 * Optional `capacites` list (ids of the official programme, e.g. "2bac.integrale.c3").
 * Wrong format, a capacité of another niveau than `level`, or an id unknown
 * to the given programme are blocking errors.
 */
function capaciteErrors(q, known) {
  if (q.capacites === undefined || q.capacites === null) return [];
  if (!Array.isArray(q.capacites)) return ['capacites_not_list'];
  const set = known ? new Set(known instanceof Map ? known.keys() : known) : null;
  const errors = [];
  for (const id of q.capacites) {
    if (!CAPACITE_ID_RE.test(String(id))) errors.push(`capacite_invalid:${id}`);
    else if (q.level && q.level !== 'tc' && capaciteNiveau(id) !== q.level) errors.push(`capacite_niveau:${id}`);
    else if (set && !set.has(id)) errors.push(`capacite_unknown:${id}`);
  }
  if (new Set(q.capacites).size !== q.capacites.length) errors.push('capacite_duplicate');
  return errors;
}

/**
 * Groups CSV rows into questions: a row whose "parent" column holds the id
 * of another row becomes an item of that question's mini-bank.
 */
export function csvRowsToQuestions(rows) {
  const questions = [];
  const byId = new Map();
  const children = [];
  rows.forEach((row) => {
    const q = csvRowToQuestion(row);
    if (row.parent) children.push({ parent: row.parent, q });
    else { questions.push(q); if (q.id) byId.set(q.id, q); }
  });
  children.forEach(({ parent, q }) => {
    const host = byId.get(parent);
    if (host) (host.miniBank ??= []).push({ ...q, skill: q.skill || host.skill, capacites: q.capacites ?? host.capacites });
    else questions.push({ ...q, _orphanParent: parent });
  });
  return questions;
}

/** Reads an uploaded file's text (CSV or JSON template) into question objects. */
export function parseImportText(text, filename = '') {
  const trimmed = String(text).replace(/^﻿/, '').trim();
  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const data = JSON.parse(trimmed);
    return Array.isArray(data) ? data : data.questions || [];
  }
  return csvRowsToQuestions(parseCsv(trimmed));
}

/**
 * Full review of one draft: blocking ERRORS (must be fixed before approval)
 * and WARNINGS (allowed, but worth a look).
 */
export function validateDraft(q, { skills, capacites, miniBankSizes = SETTINGS.practice.miniBankSize } = {}) {
  const errors = validateQuestion(q, { mode: 'exam', skills, capacites });
  const warnings = [];
  if (q?._orphanParent) errors.push(`minibank_parent_unknown:${q._orphanParent}`);
  const wrongIds = (q?.options || []).map((o) => o.id).filter((id) => id !== q.answer);
  const noted = Object.keys(q?.misconceptions || {}).filter((k) => wrongIds.includes(k));
  if (wrongIds.length && noted.length === 0) warnings.push('no_misconception_notes');
  const bank = Array.isArray(q?.miniBank) ? q.miniBank : [];
  const expected = miniBankSizes[q?.difficulty];
  if (expected !== undefined && bank.length !== expected) warnings.push(`minibank_size:${bank.length}/${expected}`);
  bank.forEach((item, i) => {
    validateQuestion({ points: 1, level: q.level, ...item, skill: item.skill || q.skill }, { mode: 'practice', skills, capacites })
      .forEach((e) => errors.push(`minibank[${i + 1}]:${e}`));
  });
  if (!q?.hint) warnings.push('no_hint');
  if (!Array.isArray(q?.capacites) || !q.capacites.length) warnings.push('no_capacites');
  return { errors, warnings };
}

/** Validates a whole list; returns { valid:[], invalid:[{index, question, errors}] }. */
export function validateAll(questions, opts) {
  const valid = []; const invalid = [];
  questions.forEach((q, index) => {
    const errors = validateQuestion(q, opts);
    (errors.length ? invalid : valid).push(errors.length ? { index, question: q, errors } : q);
  });
  return { valid, invalid };
}
