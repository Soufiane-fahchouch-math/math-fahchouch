// ─────────────────────────────────────────────────────────────
// CONTENT IMPORT & REVIEW QUEUE (SPEC §7)
//  1. The teacher uploads a CSV/JSON file (templates/) of DRAFT questions.
//  2. A validation report lists blocking errors and remarks per item.
//  3. Each draft shows: student view, skill, difficulty, misconception
//     notes, explanation, hint, mini-bank.
//  4. Approve / Edit / Reject. Only APPROVED items join the banks and
//     exams; drafts with errors cannot be approved.
// Phone-usable: one column of cards, buttons wrap.
// ─────────────────────────────────────────────────────────────
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime } from '../i18n/i18n.js';
import { button, card, badge, field, notice, modal, toast, emptyState, spinner, misconceptionNote } from '../ui/components.js';
import { questionView, explanationSteps } from '../ui/question.js';
import { mathEl } from '../ui/math.js';
import { parseImportText } from '../lib/questionImport.js';

const DIFF_VARIANT = { easy: 'success', medium: 'warning', hard: 'danger' };
const STATUS_VARIANT = { draft: 'warning', approved: 'success', rejected: 'danger' };
const LETTERS = 'ABCDEF';

/** Turns a validation code ("options_count:5/6", "minibank[2]:text_missing") into a sentence. */
export function errorMessage(code) {
  const mb = String(code).match(/^minibank\[(\d+)\]:(.*)$/);
  if (mb) return t('importErr.minibank', { n: mb[1], message: errorMessage(mb[2]) });
  const [key, ...rest] = String(code).split(':');
  const text = t(`importErr.${key}`, { detail: rest.join(':') });
  return text === `importErr.${key}` ? code : text;
}

function issueList(title, codes, variant) {
  if (!codes?.length) return null;
  return notice(h('div', null, h('strong', null, title), h('ul', { class: 'steps' }, codes.map((c) => h('li', null, errorMessage(c))))), variant);
}

function draftDetails(q) {
  const opts = q.options || [];
  const letterOf = (id) => LETTERS[opts.findIndex((o) => o.id === id)] || id;
  const notes = Object.entries(q.misconceptions || {});
  const bank = q.miniBank || [];
  return h('div', { class: 'stack-sm' },
    h('p', null, badge(t('teacher.queue.key', { id: letterOf(q.answer) }), 'success', 'check')),
    notes.length ? h('div', { class: 'stack-sm' }, h('h4', null, t('teacher.queue.misconceptions')),
      notes.map(([id, note]) => h('div', { class: 'row' }, badge(letterOf(id)), misconceptionNote(note)))) : null,
    h('h4', null, t('teacher.queue.explanation')), explanationSteps(q.explanation || []),
    q.hint ? h('p', null, h('strong', null, `${t('teacher.queue.hint')} : `), mathEl('span', q.hint)) : null,
    h('details', null,
      h('summary', null, t('teacher.queue.miniBank', { count: bank.length })),
      h('div', { class: 'stack-sm', style: { 'margin-block-start': 'var(--space-3)' } },
        bank.map((item, i) => h('div', { class: 'card card-flat stack-sm' },
          h('div', { class: 'row' }, h('b', null, `${i + 1}.`), badge(t(`difficulty.${item.difficulty}`), DIFF_VARIANT[item.difficulty])),
          mathEl('div', item.text || ''),
          h('ul', { class: 'list' }, (item.options || []).map((o, j) => h('li', { class: 'row' },
            h('b', null, LETTERS[j]), mathEl('span', o.text || '', { class: 'grow' }),
            o.id === item.answer ? badge(t('teacher.key'), 'success', 'check') : null))),
          item.explanation?.length ? explanationSteps(item.explanation) : null)))));
}

function editDialog(api, draft, onSaved) {
  const q = structuredClone(draft.question);
  // Always offer 6 choice slots (a–f) so missing choices can be added here.
  const existing = Array.isArray(q.options) ? q.options : [];
  const ids = 'abcdef'.split('');
  const opts = existing.slice(0, 6).concat(ids.filter((id) => !existing.some((o) => o.id === id)).slice(0, Math.max(0, 6 - existing.length)).map((id) => ({ id, text: '' })));
  const text = field({ label: t('teacher.queue.fText'), multiline: true, value: q.text || '' });
  const optionFields = opts.map((o, i) => field({ label: t('teacher.queue.fOption', { id: LETTERS[i] }), value: o.text || '' }));
  const answer = field({ label: t('teacher.queue.fAnswer'), value: q.answer, options: opts.map((o, i) => ({ value: o.id, label: LETTERS[i] })) });
  const difficulty = field({ label: t('teacher.queue.fDifficulty'), value: q.difficulty, options: ['easy', 'medium', 'hard'].map((d) => ({ value: d, label: t(`difficulty.${d}`) })) });
  const skill = field({ label: t('teacher.queue.fSkill'), value: q.skill || '' });
  const points = field({ label: t('teacher.queue.fPoints'), type: 'number', value: String(q.points ?? 1), attrs: { step: '0.25', min: '0.25' } });
  const explanation = field({ label: t('teacher.queue.fExplanation'), multiline: true, value: (q.explanation || []).join('\n') });
  const hint = field({ label: t('teacher.queue.fHint'), value: q.hint || '' });
  const miscFields = opts.map((o, i) => field({ label: t('teacher.queue.fMisconception', { id: LETTERS[i] }), value: q.misconceptions?.[o.id] || '' }));

  const m = modal({
    title: t('teacher.queue.editTitle'), wide: true,
    body: h('div', { class: 'stack' },
      text,
      h('div', { class: 'grid-2' }, optionFields),
      h('div', { class: 'grid-3' }, answer, difficulty, points),
      skill,
      h('div', { class: 'grid-2' }, miscFields),
      explanation, hint,
      h('p', { class: 'muted' }, t('teacher.queue.miniBankNote'))),
    actions: [button(t('common.save'), { variant: 'primary', iconName: 'check', onClick: async () => {
      const misconceptions = {};
      opts.forEach((o, i) => { const v = miscFields[i].control.value.trim(); if (v) misconceptions[o.id] = v; });
      const updated = {
        ...q,
        text: text.control.value.trim(),
        options: opts.map((o, i) => ({ ...o, text: optionFields[i].control.value.trim() })).filter((o) => o.text),
        answer: answer.control.value,
        difficulty: difficulty.control.value,
        skill: skill.control.value.trim(),
        points: Number(points.control.value),
        explanation: explanation.control.value.split('\n').map((s) => s.trim()).filter(Boolean),
        hint: hint.control.value.trim(),
        misconceptions,
      };
      try { await api.updateDraft(draft.id, updated); m.close(); toast(t('teacher.saved'), 'success'); onSaved(); }
      catch (err) { toast(t(`errors.${err.code || 'generic'}`), 'danger'); }
    } })],
  }).open();
}

function draftCard(api, d, refresh) {
  const q = d.question || {};
  const canApprove = !d.errors.length;
  const decide = async (decision) => {
    try {
      await api.reviewDraft(d.id, decision);
      if (decision === 'approved') toast(t('teacher.queue.approvedToast'), 'success');
      if (decision === 'rejected') toast(t('teacher.queue.rejectedToast'));
      refresh();
    } catch (err) { toast(t(`errors.${err.code || 'generic'}`), 'danger'); }
  };
  const preview = q.text && Array.isArray(q.options)
    ? questionView({ q: { ...q, points: q.points }, headingTag: 'h3' })
    : notice(errorMessage('text_missing'), 'danger');
  if (preview.querySelector) {
    const head = preview.querySelector('.question-head h3');
    if (head) head.textContent = t('teacher.queue.studentView');
  }
  return h('article', { class: 'card stack' },
    h('div', { class: 'row' },
      badge(t(`teacher.queue.status.${d.status}`), STATUS_VARIANT[d.status]),
      q.difficulty ? badge(t(`difficulty.${q.difficulty}`), DIFF_VARIANT[q.difficulty]) : null,
      badge(d.skill?.label || q.skill || '?', 'primary'),
      h('small', { class: 'muted grow' }, q.id ? `${q.id} · ` : '', formatDateTime(d.importedAt))),
    issueList(t('teacher.queue.errors'), d.errors, 'danger'),
    issueList(t('teacher.queue.warnings'), d.warnings, 'warning'),
    preview,
    draftDetails(q),
    h('div', { class: 'row' },
      d.status !== 'approved' ? button(t('teacher.queue.approve'), {
        variant: 'primary', iconName: 'check',
        attrs: { disabled: !canApprove, title: canApprove ? undefined : t('teacher.queue.cannotApprove') },
        onClick: () => decide('approved'),
      }) : null,
      button(t('teacher.queue.edit'), { variant: 'outline', iconName: 'pencil', onClick: () => editDialog(api, d, refresh) }),
      d.status !== 'rejected' ? button(t('teacher.queue.reject'), { variant: 'ghost', iconName: 'x', onClick: () => decide('rejected') }) : null,
      d.status !== 'draft' ? button(t('teacher.queue.toDraft'), { variant: 'ghost', iconName: 'rotate', onClick: () => decide('draft') }) : null),
    !canApprove ? h('small', { class: 'muted' }, t('teacher.queue.cannotApprove')) : null);
}

export async function renderReviewQueue(api) {
  let filter = 'draft';
  const summary = h('p', { class: 'muted', 'aria-live': 'polite' });
  const reportBox = h('div', { 'aria-live': 'polite' });
  const listBox = h('div', { class: 'stack' });
  const filterBar = h('div', { class: 'tablist', role: 'group', 'aria-label': t('teacher.queue.title') });

  async function refresh() {
    const s = await api.getBankSummary();
    summary.textContent = t('teacher.queue.summary', s);
    clear(filterBar).append(...['draft', 'approved', 'rejected', 'all'].map((f) => h('button', {
      type: 'button', class: 'tab', 'aria-pressed': String(f === filter),
      'aria-selected': String(f === filter),
      onClick: () => { filter = f; refresh(); },
    }, t(`teacher.queue.filter.${f}`), f !== 'all' ? ` (${s[f]})` : '')));
    clear(listBox).append(spinner());
    const drafts = await api.listDrafts(filter === 'all' ? {} : { status: filter });
    clear(listBox).append(...(drafts.length ? drafts.map((d) => draftCard(api, d, refresh)) : [emptyState(t('teacher.queue.empty'), 'file')]));
  }

  const fileInput = h('input', { id: 'import-file', type: 'file', accept: '.csv,.json,text/csv,application/json', class: 'input' });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    clear(reportBox);
    let questions;
    try { questions = parseImportText(await file.text(), file.name); }
    catch { reportBox.append(notice(t('teacher.queue.badFile'), 'danger')); return; }
    if (!questions.length) { reportBox.append(notice(t('teacher.queue.badFile'), 'danger')); return; }
    try {
      const { added, report } = await api.importDrafts(questions);
      reportBox.append(card(h('div', { class: 'stack-sm' },
        h('p', null, badge(t('teacher.queue.imported', { count: added }), 'primary'), ' ',
          badge(t('teacher.queue.valid', { count: report.valid }), 'success'), ' ',
          report.invalid.length ? badge(t('teacher.queue.invalid', { count: report.invalid.length }), 'danger') : null),
        report.invalid.map((it) => issueList(`${t('teacher.queue.item', { n: it.index + 1 })}${it.id ? ` (${it.id})` : ''}`, it.errors, 'danger'))),
      { title: t('teacher.queue.reportTitle'), titleIcon: 'file' }));
      filter = 'draft';
      fileInput.value = '';
      refresh();
    } catch (err) { reportBox.append(notice(t(`errors.${err.code || 'generic'}`), 'danger')); }
  });

  const root = h('div', { class: 'stack-lg' },
    card(h('div', { class: 'stack' },
      h('p', null, t('teacher.queue.intro')),
      notice(t('teacher.queue.approvedOnly'), 'info', 'lock'),
      h('div', { class: 'field' }, h('label', { for: 'import-file' }, icon('upload'), ' ', t('teacher.queue.file')), fileInput),
      summary), { title: t('teacher.queue.title'), titleIcon: 'upload' }),
    reportBox,
    filterBar,
    listBox);
  await refresh();
  return root;
}
