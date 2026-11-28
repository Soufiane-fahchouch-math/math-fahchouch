// CSV export (opens directly in Excel, French settings).
//   • separator ";" (French Excel), UTF-8 with BOM so accents display well
//   • protects against "formula injection": a student name starting with
//     = + - @ would otherwise be executed by Excel.
export function escapeCell(value, separator = ';') {
  if (value === null || value === undefined) return '';
  let s = typeof value === 'number' ? String(value).replace('.', ',') : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (s.includes('"') || s.includes(separator) || s.includes('\n') || s.includes('\r')) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * @param {object[]} rows
 * @param {{key:string,label:string}[]} columns
 */
export function toCsv(rows, columns, { separator = ';', bom = true } = {}) {
  const lines = [columns.map((c) => escapeCell(c.label, separator)).join(separator)];
  for (const row of rows) lines.push(columns.map((c) => escapeCell(row[c.key], separator)).join(separator));
  return (bom ? '﻿' : '') + lines.join('\r\n');
}

/** Triggers a download in the browser. */
export function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
