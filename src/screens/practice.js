// Personal practice after an exam (no grade impact):
// "Rappel de cours" → the missed question with its explanation →
// mini-bank items from easier to harder → mastery badge (2 of last 3).
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, card, badge, rappelCard, misconceptionNote, emptyState, figure } from '../ui/components.js';
import { explanationSteps } from '../ui/question.js';
import { mathEl } from '../ui/math.js';
import { practiceRunner } from '../ui/practiceRunner.js';

export function title() { return t('practice.title'); }

function masteryDots(progress) {
  const dots = [];
  for (let i = 0; i < progress.window; i++) {
    const v = progress.recent[i];
    dots.push(h('i', { class: v === undefined ? '' : v ? 'ok' : 'ko' }));
  }
  return h('span', { class: 'mastery-dots', 'aria-hidden': 'true' }, dots);
}

export async function render({ api, params, navigate }) {
  if (!(await api.getStudentSession())) { navigate('/class', { replace: true }); return h('div'); }
  const set = await api.getPracticeSet(params.skill);
  const masteryBox = h('div', { 'aria-live': 'polite' });

  function renderMastery(mastered, progress) {
    clear(masteryBox).append(mastered
      ? badge(t('practice.mastered'), 'mastered', 'trophy')
      : h('span', { class: 'row' }, masteryDots(progress), h('small', { class: 'muted' }, t('practice.masteryHint', { count: progress.remaining }))));
  }
  renderMastery(set.mastered, set.progress);

  const sources = set.sources.length ? card(set.sources.map((s) => h('div', { class: 'stack-sm' },
    h('p', { class: 'muted' }, s.examTitle),
    mathEl('div', s.text),
    s.figure ? figure(s.figure, s.figureAlt) : null,
    h('p', null, h('strong', null, t('practice.correctWas')), ' ', mathEl('span', s.answerText)),
    misconceptionNote(s.misconception),
    explanationSteps(s.explanation))), { title: t('practice.missedQuestion'), titleIcon: 'book' }) : null;

  const runner = set.items.length ? practiceRunner({
    items: set.items,
    check: (item, value) => api.checkPracticeAnswer({ itemId: item.id, value }),
    rappelFor: () => set.skill,
    afterCheck: (item, res) => { renderMastery(res.mastered, res.progress); return null; },
    onFinish: ({ correct, total }) => h('div', { class: 'card card-lg celebrate' },
      h('span', { class: 'big-icon' }, icon('trophy')),
      h('h2', null, t('practice.finished')),
      h('p', null, t('practice.finishedText', { correct, total })),
      masteryBox,
      h('div', { class: 'row', style: { 'justify-content': 'center' } },
        button(t('practice.again'), { variant: 'outline', iconName: 'rotate', onClick: () => window.dispatchEvent(new HashChangeEvent('hashchange')) }),
        button(t('result.backHome'), { variant: 'primary', iconName: 'home', href: '#/student' }))),
  }) : emptyState(t('practice.noItems'));

  return h('div', { class: 'container stack-lg' },
    h('div', { class: 'practice-head' },
      h('div', { class: 'grow' }, h('p', { class: 'muted' }, t('practice.title'), ' · ', t('practice.noGrade')), h('h1', null, set.skill.label)),
      masteryBox),
    rappelCard(set.skill),
    sources,
    runner);
}
