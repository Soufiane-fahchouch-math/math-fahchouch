// ─────────────────────────────────────────────────────────────
// QUESTION IMPORT (pure, tested): reads the CSV/JSON template from
// templates/ and checks every question before it is accepted.
// Guide: docs/GUIDE_IMPORT_QUESTIONS.md
// ─────────────────────────────────────────────────────────────
import { DIFFICULTIES } from './mastery.js';
import { SETTINGS } from '../config/settings.js';
import { splitMath } from '../ui/math.js';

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
 * @param {{mode?:'exam'|'practice', skills?:string[]}} opts
 * @returns {string[]} list of error codes with details ("" if valid)
 */
export function validateQuestion(q, { mode = 'exam', skills } = {}) {
  const errors = [];
  if (!q || typeof q !== 'object') return ['not_an_object'];
  if (!q.text || !String(q.text).trim()) errors.push('text_missing');
  else if (!mathIsBalanced(q.text)) errors.push('text_math_unbalanced');
  if (!q.skill) errors.push('skill_missing');
  else if (skills && !skills.includes(q.skill)) errors.push(`skill_unknown:${q.skill}`);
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

/** Validates a whole list; returns { valid:[], invalid:[{index, question, errors}] }. */
export function validateAll(questions, opts) {
  const valid = []; const invalid = [];
  questions.forEach((q, index) => {
    const errors = validateQuestion(q, opts);
    (errors.length ? invalid : valid).push(errors.length ? { index, question: q, errors } : q);
  });
  return { valid, invalid };
}
