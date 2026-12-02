// One course QCM: choose → (optional) hint → Validate → right/wrong +
// "Tu as probablement…" + detailed correction → Try again.
// Auto-graded on the device (course answers are public). No grade impact.
import { h, clear, append } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/i18n.js';
import { button, badge, notice, misconceptionNote } from './components.js';
import { questionView, explanationSteps } from './question.js';
import { mathEl } from './math.js';
import { shuffle, newSeed } from '../lib/shuffle.js';

const DIFF_VARIANT = { easy: 'success', medium: 'warning', hard: 'danger' };

/**
 * @param {object} ex        exercise from the lesson JSON
 * @param {number} number    1, 2, 3… inside the paragraph
 * @param {{previous?: {ok:boolean}, onResult?: (correct:boolean)=>void, onSkip?: ()=>void, onNext?: ()=>void, nextLabel?: string}} opts
 *   onSkip → adds a « Passer » button; onNext → adds a « Suivant » button after the correction (Entraînement).
 */
export function qcmCard(ex, number, { previous, onResult, onSkip, onNext, nextLabel = t('common.next'), misconceptionLabel, heading = t('courses.exercise', { n: number }) } = {}) {
  const root = h('div', { class: 'qcm' });

  function render() {
    clear(root);
    const q = { id: ex.id, text: ex.question, figure: ex.figure?.svg || null, figureAlt: ex.figure?.alt || '', options: shuffle(ex.options, `${newSeed()}|${ex.id}`) };
    let selected = null;
    const extraHead = [
      badge(t(`difficulty.${ex.difficulty}`), DIFF_VARIANT[ex.difficulty]),
      previous ? badge(previous.ok ? t('courses.doneOk') : t('courses.doneKo'), previous.ok ? 'success' : '', previous.ok ? 'check' : null) : null,
    ];
    let view = questionView({ q, number, extraHead, headingTag: 'h4', onChange: (v) => { selected = v; validate.disabled = false; } });
    view.querySelector('.question-head h4').textContent = heading;

    const hintBox = h('div', { hidden: true }, notice(mathEl('span', ex.hint), 'info', 'bulb'));
    const hintBtn = button(t('practice.hint'), {
      variant: 'ghost', size: 'sm', iconName: 'bulb',
      attrs: { 'aria-expanded': 'false' },
      onClick: () => { hintBox.hidden = !hintBox.hidden; hintBtn.setAttribute('aria-expanded', String(!hintBox.hidden)); },
    });
    const validate = button(t('practice.check'), { variant: 'primary', iconName: 'check', attrs: { disabled: true } });
    const feedback = h('div', { class: 'stack-sm', 'aria-live': 'polite' });

    validate.addEventListener('click', () => {
      if (!selected) return;
      const ok = selected === ex.answer;
      onResult?.(ok);
      previous = { ok };
      const revealed = questionView({ q, number, selected, reveal: { answer: ex.answer, chosen: selected }, headingTag: 'h4' });
      revealed.querySelector('.question-head').replaceWith(view.querySelector('.question-head'));
      view.replaceWith(revealed);
      view = revealed;
      actions.remove();
      append(clear(feedback), [
        h('div', { class: ['feedback', ok ? 'ok' : 'ko'] }, icon(ok ? 'check' : 'x'), ok ? t('practice.correct') : t('practice.wrong')),
        ok ? null : misconceptionNote(ex.misconceptions?.[selected], misconceptionLabel),
        h('div', { class: 'card card-flat stack-sm' }, h('h5', null, t('courses.correction')), explanationSteps(ex.correction)),
        h('div', { class: ['row', onNext ? 'between' : 'end'] },
          button(t('courses.retry'), { variant: 'outline', size: 'sm', iconName: 'rotate', onClick: render }),
          onNext ? button(nextLabel, { variant: 'primary', iconEnd: 'arrowRight', onClick: onNext }) : null),
      ]);
      if (onNext) feedback.querySelector('.btn-primary')?.focus({ preventScroll: true });
    });

    const skipBtn = onSkip ? button(t('training.skip'), { variant: 'ghost', iconEnd: 'arrowRight', onClick: onSkip }) : null;
    const actions = h('div', { class: 'row between' }, hintBtn, h('div', { class: 'row' }, skipBtn, validate));
    root.append(view, hintBox, actions, feedback);
  }

  render();
  return root;
}
