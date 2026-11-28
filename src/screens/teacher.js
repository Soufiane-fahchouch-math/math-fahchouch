// ─────────────────────────────────────────────────────────────
// TEACHER DASHBOARD (computer-first, usable on phone)
// Tabs: Home · Results · Tests · Question review (rescoring) ·
//       Mastery · Import & review queue (teacherReview.js)
// ─────────────────────────────────────────────────────────────
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime, formatNumber } from '../i18n/i18n.js';
import { button, card, badge, field, notice, tabs, modal, confirmDialog, toast, emptyState, spinner } from '../ui/components.js';
import { mathEl } from '../ui/math.js';
import { downloadText } from '../lib/csv.js';
import { renderReviewQueue } from './teacherReview.js';

export function title() { return t('teacher.title'); }

const pct = (x) => `${Math.round((x || 0) * 100)} %`;
const fmtScore = (s) => (s === null || s === undefined ? '—' : formatNumber(s));
const errText = (err) => t(`errors.${err?.code || 'generic'}`);

function loginForm(api, onDone) {
  const email = field({ label: t('teacher.email'), type: 'email', autocomplete: 'username', required: true });
  const password = field({ label: t('teacher.password'), type: 'password', autocomplete: 'current-password', required: true });
  const msg = h('div', { 'aria-live': 'polite' });
  const form = h('form', { class: 'card card-lg' },
    h('h1', null, t('teacher.loginTitle')), email, password, msg,
    button(t('teacher.signIn'), { variant: 'primary', size: 'lg', block: true, type: 'submit' }),
    api.mode === 'demo' ? notice(t('teacher.demoNote'), 'info') : null);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clear(msg);
    try { await api.teacherSignIn({ email: email.control.value, password: password.control.value }); onDone(); }
    catch (err) { msg.append(notice(errText(err), 'danger')); }
  });
  return h('div', { class: 'container auth' }, form);
}

export async function render(ctx) {
  const { api } = ctx;
  const root = h('div');
  const session = await api.getTeacherSession();
  if (!session) {
    root.append(loginForm(api, () => window.dispatchEvent(new HashChangeEvent('hashchange'))));
    return root;
  }

  const exams = await api.listExams();
  const state = { examId: (exams.find((e) => e.submitted > 0) || exams[0])?.id };

  const examPicker = (onPick) => field({
    label: t('teacher.exam'), value: state.examId,
    options: exams.map((e) => ({ value: e.id, label: `${e.title}${e.state === 'draft' ? ` (${t('teacher.draft')})` : ''}` })),
    attrs: { onChange: (ev) => { state.examId = ev.target.value; onPick(); } },
  });

  const tabsEl = tabs([
    { id: 'home', label: t('teacher.tabs.home'), icon: 'home', render: () => homeTab(api) },
    { id: 'results', label: t('teacher.tabs.results'), icon: 'chart', render: () => resultsTab(api, state, examPicker) },
    { id: 'exams', label: t('teacher.tabs.exams'), icon: 'calendar', render: () => examsTab(api, ctx) },
    { id: 'review', label: t('teacher.tabs.review'), icon: 'target', render: () => reviewTab(api, state, examPicker) },
    { id: 'mastery', label: t('teacher.tabs.mastery'), icon: 'trophy', render: () => masteryTab(api) },
    { id: 'import', label: t('teacher.tabs.import'), icon: 'upload', render: () => renderReviewQueue(api) },
  ], { label: t('teacher.title'), initial: ctx.query.tab || 'home' });

  root.append(h('div', { class: 'container wide stack-lg' },
    h('div', { class: 'teacher-head' },
      h('h1', { class: 'grow' }, t('teacher.title')),
      h('small', { class: 'muted' }, session.email),
      button(t('teacher.signOut'), { variant: 'ghost', size: 'sm', iconName: 'logout', onClick: async () => { await api.teacherSignOut(); window.dispatchEvent(new HashChangeEvent('hashchange')); } })),
    tabsEl));
  return root;
}

// ── Home ─────────────────────────────────────────────────────
async function homeTab(api) {
  const d = await api.getTeacherDashboard();
  const examLine = (e) => h('div', { class: 'exam-row' },
    h('div', { class: 'meta' }, h('b', null, e.title), h('small', { class: 'muted', style: { display: 'block' } }, t('teacher.window', { from: formatDateTime(e.opensAt), to: formatDateTime(e.closesAt) }))),
    e.state === 'draft' ? badge(t('teacher.draft')) : null,
    e.submitted ? badge(t('teacher.copies', { count: e.submitted }), 'primary') : null,
    e.inProgress ? badge(`${e.inProgress} ${t('teacher.status.in_progress').toLowerCase()}`, 'warning') : null);

  const latest = d.latest;
  return h('div', { class: 'stack-lg' },
    notice(t('teacher.backup'), 'warning', 'download'),
    h('div', { class: 'grid-2' },
      card(d.current.length ? d.current.map(examLine) : emptyState(t('teacher.noCurrent'), 'calendar'), { title: t('teacher.current'), titleIcon: 'clock' }),
      card(d.upcoming.length ? d.upcoming.map(examLine) : emptyState(t('teacher.noUpcoming'), 'calendar'), { title: t('teacher.upcoming'), titleIcon: 'calendar' })),
    latest ? h('div', { class: 'grid-3' },
      card([h('p', { class: 'muted' }, latest.exam.title),
        h('div', { class: 'kpi' }, h('b', null, `${fmtScore(latest.average)}/20`), h('span', null, t('teacher.classAverage'))),
        h('p', { class: 'muted' }, t('teacher.copies', { count: latest.count }))], { title: t('teacher.latestResults'), titleIcon: 'chart' }),
      card(h('div', { class: 'stack' }, latest.mostMissed.map((m) => h('div', { class: 'bar-row' },
        h('span', null, h('b', null, t('exam.question', { n: m.number })), ' · ', h('small', { class: 'muted' }, m.skill)),
        h('b', null, pct(m.missRate)),
        h('div', { class: 'bar' }, h('i', { style: { '--value': pct(m.missRate).replace(' ', '') } }))))),
      { title: t('teacher.mostMissed'), titleIcon: 'alert' }),
      card(latest.misconceptions.length ? h('ul', { class: 'list' }, latest.misconceptions.map((m) => h('li', null,
        h('div', { class: 'row between' }, h('small', null, h('b', null, t('exam.question', { n: m.number }))), badge(String(m.count), 'warning')),
        mathEl('div', `${t('practice.probably')} ${m.note}`, { class: 'muted' })))) : emptyState('—'),
      { title: t('teacher.misconceptions'), titleIcon: 'bulb' })) : null,
    card(d.reports.length ? h('ul', { class: 'list' }, d.reports.map((r) => h('li', { class: 'row between' },
      h('div', null, h('b', null, t(`report.reasons.${r.reason}`)), ' · ', h('code', null, r.questionRef),
        r.comment ? h('p', { class: 'muted' }, r.comment) : null,
        h('small', { class: 'muted' }, formatDateTime(r.createdAt))),
      button(t('teacher.resolve'), { variant: 'outline', size: 'sm', iconName: 'check', onClick: async (e) => { await api.resolveReport(r.id); e.currentTarget.closest('li').remove(); } }))))
      : emptyState(t('teacher.noReports'), 'flag'), { title: t('teacher.reports'), titleIcon: 'flag' }));
}

// ── Results ──────────────────────────────────────────────────
async function resultsTab(api, state, examPicker) {
  const wrap = h('div', { class: 'stack-lg' });
  const body = h('div', { class: 'stack-lg' });
  const load = async () => {
    clear(body).append(spinner());
    const res = await api.getExamResults(state.examId);
    clear(body).append(resultsBody(api, res, load));
  };
  wrap.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, examPicker(load))), body);
  await load();
  return wrap;
}

function resultsBody(api, res, reload) {
  const exportBtn = button(t('teacher.export'), {
    variant: 'accent', iconName: 'download',
    onClick: async () => {
      const csv = await api.exportResultsCsv(res.exam.id);
      downloadText(`resultats-${res.exam.title.replace(/[^\w-]+/g, '_')}.csv`, csv);
    },
  });

  const action = (label, iconName, fn) => button(label, { variant: 'outline', size: 'sm', iconName, onClick: fn });
  const rows = res.rows.map((r) => h('tr', null,
    h('td', null, r.name),
    h('td', null, h('small', null, r.email)),
    h('td', { class: 'num' }, h('b', null, fmtScore(r.score))),
    h('td', { class: 'num' }, r.correct ?? '—'),
    h('td', { class: 'num' }, r.wrong ?? '—'),
    h('td', { class: 'num' }, r.skipped ?? '—'),
    h('td', { class: 'num' }, r.minutes === null ? '—' : `${r.minutes} min`),
    h('td', { class: 'num' }, r.leaves || ''),
    h('td', null, badge(t(`teacher.status.${r.status}`), { submitted: 'success', in_progress: 'warning', not_started: '', left: 'danger', timeout: 'info' }[r.status]),
      r.extraMinutes ? badge(`+${r.extraMinutes} min`, 'accent') : null),
    h('td', null, h('div', { class: 'actions-cell' },
      r.attemptId && r.status !== 'in_progress' ? action(t('teacher.reopen'), 'unlock', async () => {
        if (!(await confirmDialog({ title: t('teacher.reopen'), message: t('teacher.reopenConfirm', { name: r.name }) }))) return;
        await api.reopenAttempt(r.attemptId); toast(t('teacher.saved'), 'success'); reload();
      }) : null,
      r.status === 'in_progress' || r.status === 'not_started' ? action(t('teacher.extraTime'), 'clock', () => {
        const f = field({ label: t('teacher.extraTimeMinutes'), type: 'number', value: '10', attrs: { min: '1', max: '240' }, inputmode: 'numeric' });
        const m = modal({ title: t('teacher.extraTimeTitle', { name: r.name }), body: f, actions: [button(t('common.save'), { variant: 'primary', onClick: async () => {
          try { await api.grantExtraTime({ examId: res.exam.id, studentId: r.studentId, minutes: f.control.value }); m.close(); toast(t('teacher.saved'), 'success'); reload(); }
          catch (err) { f.setError(errText(err)); }
        } })] }).open();
      }) : null,
      action(t('teacher.fixEmail'), 'pencil', () => {
        const f = field({ label: t('teacher.newEmail'), type: 'email', value: r.email });
        const m = modal({ title: `${t('teacher.fixEmail')} — ${r.name}`, body: f, actions: [button(t('common.save'), { variant: 'primary', onClick: async () => {
          try { await api.fixStudentEmail(r.studentId, f.control.value); m.close(); toast(t('teacher.saved'), 'success'); reload(); }
          catch (err) { f.setError(errText(err)); }
        } })] }).open();
      })))));

  const sig = res.suspicious;
  return h('div', { class: 'stack-lg' },
    h('div', { class: 'grid-3' },
      card(h('div', { class: 'kpi' }, h('b', null, `${fmtScore(res.average)}/20`), h('span', null, t('teacher.classAverage')))),
      card(h('div', { class: 'kpi' }, h('b', null, String(res.count)), h('span', null, t('teacher.copies', { count: res.count })))),
      card(h('div', { class: 'stack-sm' }, exportBtn, h('small', { class: 'muted' }, t('teacher.backup'))))),
    h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null, ['name', 'email', 'score', 'correct', 'wrong', 'skipped', 'duration', 'leaves', 'status', 'actions']
        .map((k) => h('th', { scope: 'col', class: ['score', 'correct', 'wrong', 'skipped', 'duration', 'leaves'].includes(k) ? 'num' : '' }, t(`teacher.col.${k}`))))),
      h('tbody', null, rows))),
    card([h('p', { class: 'muted' }, t('teacher.suspiciousNote')),
      sig.length ? h('ul', { class: 'list' }, sig.map((s) => h('li', null, s.type === 'fast'
        ? t('teacher.sigFast', { name: s.names[0], minutes: formatNumber(s.minutes) })
        : t('teacher.sigSame', { a: s.names[0], b: s.names[1], count: s.count })))) : emptyState(t('teacher.noSuspicious'), 'check')],
    { title: t('teacher.suspicious'), titleIcon: 'eye' }));
}

// ── Tests (draft / publish / preview / corrections) ──────────
async function examsTab(api, ctx) {
  const list = await api.listExams();
  const box = h('div');
  const row = (e) => h('div', { class: 'exam-row' },
    h('div', { class: 'meta' },
      h('b', null, e.title),
      h('small', { class: 'muted', style: { display: 'block' } }, t('teacher.window', { from: formatDateTime(e.opensAt), to: formatDateTime(e.closesAt) })),
      h('small', { class: 'muted', style: { display: 'block' } }, `${t('teacher.duration', { minutes: e.durationMinutes })} · ${t('teacher.penalty', { penalty: formatNumber(e.penalty) })} · ${t('common.questions', { count: e.questionCount })}`)),
    badge(e.state === 'draft' ? t('teacher.draft') : t('teacher.published'), e.state === 'draft' ? '' : 'success'),
    badge(`${t('teacher.corrections')} : ${e.correctionsAvailable ? '✓' : '—'}`, e.correctionsAvailable ? 'info' : ''),
    h('div', { class: 'row' },
      button(t('teacher.preview'), { variant: 'outline', size: 'sm', iconName: 'eye', onClick: () => ctx.navigate(`/exam/${e.id}/start?preview=1`) }),
      button(e.state === 'draft' ? t('teacher.publish') : t('teacher.unpublish'), {
        variant: e.state === 'draft' ? 'primary' : 'outline', size: 'sm',
        onClick: async () => { await api.setExamState(e.id, e.state === 'draft' ? 'published' : 'draft'); toast(t('teacher.saved'), 'success'); refresh(); },
      }),
      button(e.correctionsReleased ? t('teacher.hide') : t('teacher.release'), {
        variant: 'ghost', size: 'sm', iconName: e.correctionsReleased ? 'lock' : 'unlock',
        attrs: { title: t('teacher.correctionsAuto') },
        onClick: async () => { await api.setCorrectionsReleased(e.id, !e.correctionsReleased); toast(t('teacher.saved'), 'success'); refresh(); },
      })));
  async function refresh() { const l = await api.listExams(); clear(box).append(card(l.map(row))); }
  box.append(card(list.map(row)));
  return box;
}

// ── Question review: stats, cancel a question, change the key ─
async function reviewTab(api, state, examPicker) {
  const wrap = h('div', { class: 'stack-lg' });
  const body = h('div', { class: 'stack' });
  const load = async () => {
    clear(body).append(spinner());
    const res = await api.getExamResults(state.examId);
    clear(body).append(h('h2', null, t('teacher.review')), ...res.questions.map((q) => reviewCard(api, res, q, load)));
  };
  wrap.append(examPicker(load), body);
  await load();
  return wrap;
}

function reviewCard(api, res, q, reload) {
  const rescore = async (changes) => {
    if (!(await confirmDialog({ title: t('teacher.rescoreConfirm'), message: t('teacher.backup') }))) return;
    try {
      const r = await api.rescoreExam(res.exam.id, changes);
      toast(t('teacher.rescored', { count: r.changed }), 'success');
      reload();
    } catch (err) { toast(errText(err), 'danger'); }
  };
  const keySelect = h('select', { class: 'select compact', 'aria-label': t('teacher.changeKey') },
    q.options.map((o, i) => h('option', { value: o.id, selected: o.id === q.answer }, `${'ABCDEF'[i]} (${o.id})`)));
  keySelect.addEventListener('change', () => rescore({ keyChanges: { [q.id]: keySelect.value } }));
  return h('article', { class: 'card review-q' },
    h('div', { class: 'row between' },
      h('b', null, t('exam.question', { n: q.number }), ' · ', h('small', { class: 'muted' }, q.skill)),
      q.cancelled ? badge(t('teacher.cancelledBadge'), 'danger') : null),
    mathEl('div', q.text),
    h('div', { class: 'rates' },
      badge(`${pct(q.wrongRate)} ${t('teacher.wrongRate')}`, 'danger'),
      badge(`${pct(q.idkRate)} ${t('teacher.idkRate')}`, 'warning')),
    h('div', { class: 'bar-row' }, h('span'), h('span'), h('div', { class: 'bar' }, h('i', { style: { '--value': pct(q.wrongRate + q.idkRate).replace(' ', '') } }))),
    h('ul', { class: 'list' }, q.options.map((o, i) => h('li', { class: 'row' },
      h('b', null, 'ABCDEF'[i]), mathEl('span', o.text, { class: 'grow' }),
      o.id === q.answer ? badge(t('teacher.key'), 'success', 'check') : null,
      h('small', { class: 'muted' }, String(q.choices?.[o.id] || 0))))),
    h('div', { class: 'row' },
      h('label', { class: 'row' }, h('small', null, t('teacher.changeKey')), keySelect),
      button(q.cancelled ? t('teacher.restoreQ') : t('teacher.cancelQ'), {
        variant: q.cancelled ? 'outline' : 'danger', size: 'sm', iconName: q.cancelled ? 'rotate' : 'x',
        onClick: () => rescore(q.cancelled ? { restore: [q.id] } : { cancel: [q.id] }),
      })));
}

// ── Mastery per skill (class) ────────────────────────────────
async function masteryTab(api) {
  const rows = await api.getClassMastery();
  return card(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', null, h('tr', null, ['skill', 'mastered', 'practicing', 'none'].map((k) => h('th', { scope: 'col', class: k === 'skill' ? '' : 'num' }, t(`teacher.masteryCol.${k}`))))),
    h('tbody', null, rows.map((r) => h('tr', null,
      h('td', null, r.label),
      h('td', { class: 'num' }, badge(String(r.mastered), 'mastered')),
      h('td', { class: 'num' }, badge(String(r.practicing), 'warning')),
      h('td', { class: 'num' }, String(r.none))))))),
  { title: t('teacher.masteryTitle'), titleIcon: 'trophy' });
}
