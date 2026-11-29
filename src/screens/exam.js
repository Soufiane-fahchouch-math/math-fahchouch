// ─────────────────────────────────────────────────────────────
// EXAM PAGE
//  • all questions on one page, 6 options + "Je ne sais pas"
//  • sticky countdown (server time), progress bar, question-number grid
//  • every choice is saved: first on the device (queue), then to the server
//  • offline: answers wait and are sent when the network returns (bounded by the timer)
//  • leaving the tab: 1st = warning, 2nd = attempt closed
//  • time over: automatic submission with the saved answers
// The server re-checks everything; this page is only the friendly side.
// ─────────────────────────────────────────────────────────────
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, progressBar, timerChip, qGridCell, gridLegend, modal, confirmDialog, fontSizeControl, toast } from '../ui/components.js';
import { questionView } from '../ui/question.js';
import { clockOffset, remainingMs, timerLevel, formatDuration } from '../lib/timer.js';
import { initialLeaveState, leaveReducer, syncLeave } from '../lib/leaveTab.js';
import { createAnswerQueue } from '../lib/offlineQueue.js';
import { IDK } from '../lib/scoring.js';
import { SETTINGS } from '../config/settings.js';

export function title() { return t('exam.progress'); }

function safeStorage() { try { return localStorage; } catch { return null; } }

export async function render({ api, params, query, navigate, onCleanup }) {
  const preview = query.preview === '1';
  if (!preview && !(await api.getStudentSession())) { navigate('/class', { replace: true }); return h('div'); }

  // Exams are ONLINE ONLY: never start from a cached page without network.
  if (!navigator.onLine) throw Object.assign(new Error('offline'), { code: 'exam_online' });

  // ── start or resume the attempt, measuring the clock offset ──
  let payload;
  const sentAt = Date.now();
  try {
    payload = await api.startAttempt(params.id, { preview });
  } catch (err) {
    if (err.code === 'already_done') { navigate(`/result/${params.id}`, { replace: true }); return h('div'); }
    throw err;
  }
  const offset = clockOffset({ serverNow: payload.serverNow, requestSentAt: sentAt, responseReceivedAt: Date.now() });
  const serverNow = () => Date.now() + offset;
  const { attemptId, questions, endsAt, graceSeconds } = payload;
  const resultPath = preview ? `/result/${payload.examId}?attempt=${attemptId}` : `/result/${payload.examId}`;

  const queue = createAnswerQueue({ storage: safeStorage() });
  const answers = { ...payload.answers };
  queue.pending(attemptId).forEach((item) => { answers[item.questionId] = item.value; }); // unsent local choices win

  let leave = syncLeave(initialLeaveState(), payload.leaveCount);
  let finishing = false;
  let currentIndex = 0;

  // ── header bar ──
  const timer = timerChip();
  const progress = progressBar({ label: t('exam.progress'), max: questions.length });
  const saveState = h('span', { class: 'save-state', role: 'status', 'aria-live': 'polite' });
  const gridPanel = h('div', { class: 'grid-panel', id: 'qgrid-panel', hidden: true });
  const gridToggle = button(t('exam.grid.toggle'), {
    variant: 'outline', size: 'sm', iconName: 'grid',
    attrs: { class: 'grid-toggle', 'aria-expanded': 'false', 'aria-controls': 'qgrid-panel' },
    onClick: () => {
      gridPanel.style.setProperty('--grid-top', `${top.getBoundingClientRect().bottom + 8}px`);
      gridPanel.hidden = !gridPanel.hidden;
      gridToggle.setAttribute('aria-expanded', String(!gridPanel.hidden));
    },
  });

  const top = h('div', { class: 'exam-top' },
    h('div', { class: 'container wide stack-sm' },
      h('div', { class: 'row between exam-controls' }, timer, h('div', { class: 'row' }, fontSizeControl(), gridToggle)),
      h('div', { class: 'row exam-status' }, progress, saveState)));

  // ── questions ──
  const stateOf = (qid) => (answers[qid] === undefined || answers[qid] === null ? 'unanswered' : answers[qid] === IDK ? 'idk' : 'answered');

  function renderGrid() {
    clear(gridPanel).append(h('div', { class: 'card stack-sm' },
      h('h2', { class: 'card-title' }, icon('grid'), t('exam.grid.title')),
      h('div', { class: 'qgrid' }, questions.map((q, i) => qGridCell(i + 1, {
        state: stateOf(q.id), current: i === currentIndex,
        onClick: () => jumpTo(i),
      }))),
      gridLegend()));
    const answered = questions.filter((q) => stateOf(q.id) !== 'unanswered').length;
    progress.update(answered, questions.length);
  }

  function jumpTo(i) {
    currentIndex = i;
    const card = document.getElementById(`question-${questions[i].id}`);
    if (card) {
      // land just under the sticky timer bar
      const y = card.getBoundingClientRect().top + window.scrollY - top.getBoundingClientRect().bottom - 12;
      window.scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    card?.querySelector('input:checked, input')?.focus({ preventScroll: true });
    if (matchMedia('(max-width: 959px)').matches) { gridPanel.hidden = true; gridToggle.setAttribute('aria-expanded', 'false'); }
    renderGrid();
  }

  // ── saving (device first, then server) ──
  let flushing = false;
  let again = false;
  async function flush() {
    if (flushing) { again = true; return; }
    flushing = true;
    try {
      do {
        again = false;
        await queue.flush(attemptId, (item) => api.saveAnswer({ attemptId, questionId: item.questionId, value: item.value }),
          { serverNow: serverNow(), endsAt, graceSeconds });
      } while (again);
    } finally {
      flushing = false;
      updateSaveState();
    }
  }

  function updateSaveState() {
    const pending = queue.pending(attemptId).length;
    saveState.classList.toggle('offline', pending > 0);
    clear(saveState).append(...(pending > 0
      ? [icon('cloudOff'), t('exam.save.offline', { count: pending })]
      : [icon('cloudCheck'), t('exam.save.saved')]));
  }

  function choose(qid, value) {
    if (finishing) return;
    answers[qid] = value;
    currentIndex = questions.findIndex((q) => q.id === qid);
    queue.enqueue({ attemptId, questionId: qid, value, clientAt: serverNow() });
    clear(saveState).append(icon('cloudCheck'), t('exam.save.saving'));
    renderGrid();
    flush();
  }

  const list = h('div', { class: 'stack' },
    questions.map((q, i) => questionView({ q, number: i + 1, selected: answers[q.id] ?? null, showIdk: true, onChange: (v) => choose(q.id, v) })));

  // ── finishing ──
  async function finish(reason) {
    if (finishing) return;
    finishing = true;
    const overlay = modal({ title: t('exam.sending'), dismissible: false, body: h('div', { class: 'spinner' }) }).open();
    await flush().catch(() => {});
    for (let tryNo = 0; tryNo < 20; tryNo++) {
      try {
        await api.submitAttempt(attemptId, reason);
        queue.clear(attemptId);
        overlay.close();
        if (reason === 'timeout') toast(t('exam.timeUp'), 'warning', 5000);
        if (reason === 'left') toast(t('exam.closedLeft'), 'danger', 6000);
        navigate(resultPath, { replace: true });
        return;
      } catch (err) {
        if (err.code !== 'network') { overlay.close(); navigate(resultPath, { replace: true }); return; }
        await new Promise((r) => setTimeout(r, SETTINGS.ui.autosaveRetryMs));
      }
    }
    overlay.close();
    toast(t('errors.network'), 'danger', 8000); // the server will close the attempt itself at time-out
  }

  const submitBtn = button(t('exam.submit'), {
    variant: 'primary', size: 'lg', iconName: 'send',
    onClick: async () => {
      const missing = questions.filter((q) => stateOf(q.id) === 'unanswered').length;
      const ok = await confirmDialog({
        title: t('exam.submitTitle'),
        message: h('div', { class: 'stack-sm' }, missing ? h('p', null, h('strong', null, t('exam.unansweredCount', { count: missing }))) : null, h('p', null, t('exam.submitText'))),
        confirmLabel: t('exam.submit'),
      });
      if (ok) finish('manual');
    },
  });

  // ── timer (server time is the truth) ──
  function tick() {
    const ms = remainingMs({ endsAt, clientNow: Date.now(), offset });
    const text = formatDuration(ms);
    timer.update(text, timerLevel(ms), t('exam.timeLeftAria', { time: text }));
    if (ms <= 0) finish('timeout');
  }
  tick();
  const timerId = setInterval(tick, 250);
  const retryId = setInterval(() => { if (queue.pending(attemptId).length) flush(); }, SETTINGS.ui.autosaveRetryMs);

  // ── leave-tab rule ──
  let pendingWarning = false;
  async function onVisibility() {
    if (finishing) return;
    if (document.visibilityState === 'hidden') {
      const r = leaveReducer(leave, { type: 'leave', at: Date.now() });
      leave = r.state;
      if (r.effect === 'none') return;
      try {
        const res = await api.recordLeave(attemptId);
        leave = syncLeave(leave, res.leaveCount);
        if (res.closed) { finish('left'); return; }
      } catch { /* offline: the local rule still applies */ }
      if (r.effect === 'close') finish('left');
      else pendingWarning = true;
    } else if (pendingWarning) {
      pendingWarning = false;
      const m = modal({
        title: t('exam.leaveTitle'), dismissible: false,
        body: h('div', { class: 'stack-sm' }, h('p', null, h('strong', null, t('exam.leaveText')))),
        actions: [button(t('exam.leaveOk'), { variant: 'primary', onClick: () => m.close() })],
      }).open();
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  const onOnline = () => flush();
  window.addEventListener('online', onOnline);

  // highlight the question in view
  const io = new IntersectionObserver((entries) => {
    const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (!visible) return;
    const idx = questions.findIndex((q) => `question-${q.id}` === visible.target.id);
    if (idx >= 0 && idx !== currentIndex) { currentIndex = idx; renderGrid(); }
  }, { rootMargin: '-35% 0px -55% 0px' });
  requestAnimationFrame(() => list.querySelectorAll('.question-card').forEach((c) => io.observe(c)));

  onCleanup(() => {
    clearInterval(timerId);
    clearInterval(retryId);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('online', onOnline);
    io.disconnect();
  });

  renderGrid();
  updateSaveState();
  if (queue.pending(attemptId).length) flush();

  return h('div', null,
    preview ? h('div', { class: 'preview-strip' }, t('exam.previewBanner')) : null,
    top,
    h('div', { class: 'container wide exam-layout' },
      h('aside', { class: 'exam-side' }, gridPanel),
      h('div', null,
        h('h1', { class: 'visually-hidden' }, payload.title),
        list,
        h('div', { class: 'submit-zone' }, submitBtn))));
}
