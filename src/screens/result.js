// Result: big score /20, counts, warm encouragement. Corrections (with
// "Tu as probablement…" and "Rappel de cours") only once released.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime } from '../i18n/i18n.js';
import { button, card, scoreRing, statRow, notice, rappelCard, misconceptionNote, badge } from '../ui/components.js';
import { questionView, explanationSteps } from '../ui/question.js';
import { encouragementKey } from '../lib/encouragement.js';

export function title() { return t('result.title'); }

export async function render({ api, params, query, navigate }) {
  const attemptId = query.attempt;
  if (!attemptId && !(await api.getStudentSession())) { navigate('/class', { replace: true }); return h('div'); }
  const r = await api.getResult(params.id, { attemptId });

  const head = h('section', { class: 'card card-lg result-head' },
    h('p', { class: 'muted' }, r.exam.title),
    h('h1', null, t('result.title')),
    scoreRing(r.score),
    statRow([
      { value: r.correct, label: t('result.correct'), variant: 'success' },
      { value: r.wrong, label: t('result.wrong'), variant: 'danger' },
      { value: r.skipped, label: t('result.skipped'), variant: 'warning' },
    ]),
    h('p', { class: 'encourage' }, t(`encouragement.${encouragementKey(r.score)}`)),
    r.preview ? notice(t('result.previewNote'), 'info', 'eye') : null,
    r.reason === 'left' ? notice(t('result.reasonLeft'), 'warning') : null,
    r.reason === 'timeout' ? notice(t('result.reasonTimeout'), 'info', 'clock') : null);

  const weak = r.weakSkills?.length ? card(
    h('ul', { class: 'list' }, r.weakSkills.map((s) => h('li', { class: 'skill-item' },
      h('div', { class: 'meta' }, h('b', null, s.label)),
      r.preview ? null : button(t('student.practice'), { variant: 'accent', size: 'sm', iconName: 'target', href: `#/train/${encodeURIComponent(s.id)}` })))),
    { title: t('result.weakTitle'), titleIcon: 'target' }) : null;

  let corrections;
  if (!r.correctionsAvailable) {
    corrections = card(h('div', { class: 'locked' }, icon('lock'), h('span', null, t('result.locked', { date: formatDateTime(r.exam.closesAt) }))),
      { title: t('result.corrections'), titleIcon: 'book' });
  } else {
    corrections = h('section', { class: 'stack' },
      h('h2', null, t('result.corrections')),
      r.corrections.map((c) => {
        const view = questionView({ q: c, number: c.number, selected: c.chosen, reveal: { answer: c.answer, chosen: c.chosen } });
        const variant = { correct: 'success', wrong: 'danger', idk: 'warning', blank: 'warning', cancelled: 'info' }[c.status];
        view.querySelector('.question-head').append(badge(t(`result.status.${c.status}`), variant));
        view.append(h('div', { class: 'correction stack-sm' },
          c.cancelled ? notice(t('result.cancelled'), 'info') : null,
          misconceptionNote(c.misconception),
          h('h3', null, t('result.explanation')),
          explanationSteps(c.explanation),
          rappelCard(c.skill)));
        return view;
      }));
  }

  return h('div', { class: 'container stack-lg' },
    head,
    weak,
    corrections,
    h('p', { class: 'center' }, r.preview
      ? button(t('teacher.title'), { variant: 'outline', iconName: 'arrowLeft', href: '#/teacher' })
      : button(t('result.backHome'), { variant: 'outline', iconName: 'home', href: '#/student' })));
}
