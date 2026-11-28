// ─────────────────────────────────────────────────────────────
// i18n — translation of every UI text.
//
// • Texts live in src/i18n/locales/<code>.js (never in components).
// • French is the default; English is selectable; the choice is
//   remembered on the device (localStorage).
// • To add a language (e.g. Arabic): copy fr.js to ar.js, translate,
//   set meta.dir = 'rtl', and add one line in locales/index.js.
//   The CSS uses logical properties, so RTL works without redesign.
// ─────────────────────────────────────────────────────────────
import { LOCALES, DEFAULT_LANG } from './locales/index.js';

const STORAGE_KEY = 'mcf.lang';
const listeners = new Set();
let current = DEFAULT_LANG;

/** Reads a nested key like "exam.timer.left" from an object. */
function lookup(obj, key) {
  return key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
}

/** Replaces {name} placeholders. Unknown placeholders are left as is. */
export function interpolate(str, params = {}) {
  return str.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
}

/**
 * Pure translation function (testable without a browser).
 * Plurals: if params.count is given, tries "<key>_one" / "<key>_other"
 * using the language's plural rules (in French, 0 and 1 are singular).
 * Fallback order: requested language → French → the key itself.
 */
export function translate(locales, lang, key, params) {
  const chain = [locales[lang], locales[DEFAULT_LANG]].filter(Boolean);
  for (const loc of chain) {
    let value;
    if (params && typeof params.count === 'number') {
      let form = 'other';
      try { form = new Intl.PluralRules(loc.meta.code).select(params.count); } catch { /* ignore */ }
      value = lookup(loc, `${key}_${form}`) ?? lookup(loc, `${key}_other`);
    }
    value = value ?? lookup(loc, key);
    if (typeof value === 'string') return interpolate(value, params);
  }
  return key;
}

/** Translate with the current language. */
export function t(key, params) {
  return translate(LOCALES, current, key, params);
}

/** True if a key exists (used for optional texts). */
export function has(key) {
  return typeof lookup(LOCALES[current], key) === 'string' || typeof lookup(LOCALES[DEFAULT_LANG], key) === 'string';
}

export function getLang() { return current; }

export function availableLanguages() {
  return Object.values(LOCALES).map((l) => ({ code: l.meta.code, name: l.meta.name, dir: l.meta.dir }));
}

export function getDir(lang = current) { return LOCALES[lang]?.meta.dir || 'ltr'; }

function safeStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

/** Load the saved language (or browser language) at start-up. */
export function initLang() {
  const saved = safeStorage()?.getItem(STORAGE_KEY);
  if (saved && LOCALES[saved]) current = saved;
  else current = DEFAULT_LANG; // French by default, even if the browser is in English
  applyToDocument();
  return current;
}

export function setLang(code) {
  if (!LOCALES[code] || code === current) return;
  current = code;
  try { safeStorage()?.setItem(STORAGE_KEY, code); } catch { /* private mode */ }
  applyToDocument();
  listeners.forEach((fn) => fn(code));
}

export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function applyToDocument() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current;
  document.documentElement.dir = getDir(current);
}

/** Locale-aware date/time formatting. */
export function formatDateTime(value, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  const d = value instanceof Date ? value : new Date(value);
  try { return new Intl.DateTimeFormat(LOCALES[current].meta.intl, opts).format(d); } catch { return d.toISOString(); }
}

export function formatNumber(value, opts = { maximumFractionDigits: 2 }) {
  try { return new Intl.NumberFormat(LOCALES[current].meta.intl, opts).format(value); } catch { return String(value); }
}
