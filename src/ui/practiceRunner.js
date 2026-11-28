// One-question-at-a-time practice with immediate feedback:
// right/wrong, "Tu as probablement…", step-by-step explanation, "Rappel de cours".
// Used by personal practice (after an exam) and by the public space.
import { h, clear, append } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/i18n.js';
import { button, badge, progressBar, rappelCard, misconceptionNote, notice } from './components.js';
import { questionView, explanationSteps } from './question.js';
import { shuffle, newSeed } from '../lib/shuffle.js';

/**
 * @param {object} p
 * @param {Array} p.items                 [{ id, text, options, difficulty, figure? }]
 * @param {(item, value) => Promise<{correct, answer, explanation, misconception, extra?}>} p.check
 * @param {(item) => object|null} [p.rappelFor]   skill view for the "Rappel de cours" card
 * @param {(item) => Node|null} [p.extraFor]      extra node under the question (e.g. report button)
 * @param {(item, res) => Node|null} [p.afterCheck] extra node after feedback (e.g. mastery)
 * @param {(stats) => Node} p.onFinish
 */
export function practiceRunner({ items, check, rappelFor = () => null, extraFor = () => null, afterCheck = () => null, onFinish }) {
  const seed = newSeed(); // options order changes every session (right answer is not always "A")
  const root = h('div', { class: 'stack' });
  const progress = progressBar({ max: items.length });
  let index = 0;
  let correctCount = 0;

  function show() {
    clear(root);
    if (index >= items.length) { root.append(onFinish({ correct: correctCount, total: items.length })); return; }
    const raw = items[index];
    const item = { ...raw, options: shuffle(raw.options, `${seed}|${raw.id}`) };
    let selected = null;
    progress.update(index, items.length);

    const feedback = h('div', { class: 'stack-sm', 'aria-live': 'polite' });
    const checkBtn = button(t('practice.check'), { variant: 'primary', size: 'lg', iconName: 'check' });
    let view = questionView({ q: item, onChange: (v) => { selected = v; checkBtn.disabled = false; }, headingTag: 'h2' });
    view.querySelector('.question-head h2').textContent = t('practice.progress', { n: index + 1, total: items.length });
    view.querySelector('.question-head').append(badge(t(`difficulty.${item.difficulty}`), { easy: 'success', medium: 'warning', hard: 'danger' }[item.difficulty]));
    const extra = extraFor(raw);
    if (extra) view.querySelector('.question-head').append(extra);
    checkBtn.disabled = true;

    checkBtn.addEventListener('click', async () => {
      if (!selected) return;
      checkBtn.disabled = true;
      try {
        const res = await check(raw, selected);
        if (res.correct) correctCount += 1;
        const revealed = questionView({ q: item, selected, reveal: { answer: res.answer, chosen: selected } });
        revealed.querySelector('.question-head').replaceWith(view.querySelector('.question-head'));
        view.replaceWith(revealed);
        view = revealed;
        checkBtn.remove();
        append(clear(feedback), [
          h('div', { class: ['feedback', res.correct ? 'ok' : 'ko'] }, icon(res.correct ? 'check' : 'x'), res.correct ? t('practice.correct') : t('practice.wrong')),
          res.correct ? null : misconceptionNote(res.misconception),
          h('div', { class: 'card card-flat stack-sm' }, h('h3', null, t('practice.explanation')), explanationSteps(res.explanation)),
          rappelCard(rappelFor(raw)),
          afterCheck(raw, res),
          h('div', { class: 'row end' }, button(index + 1 < items.length ? t('practice.next') : t('common.continue'), {
            variant: 'primary', size: 'lg', iconEnd: 'arrowRight',
            onClick: () => { index += 1; show(); root.scrollIntoView({ block: 'start' }); },
          }))]);
        feedback.querySelector('.feedback').focus?.();
      } catch (err) {
        checkBtn.disabled = false;
        clear(feedback).append(notice(t(`errors.${err.code || 'generic'}`), 'danger'));
      }
    });

    root.append(progress, view, h('div', { class: 'row end' }, checkBtn), feedback);
  }

  show();
  return root;
}
