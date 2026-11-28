// One question as the student sees it — used by the exam, the practice
// screens, the public space AND the teacher's review preview, so the
// teacher always previews exactly what students will get.
import { h, nextId } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/i18n.js';
import { mathEl } from './math.js';
import { figure, badge } from './components.js';
import { IDK } from '../lib/scoring.js';

const LETTERS = 'ABCDEF';

/**
 * @param {object} p
 * @param {{id,text,options:{id,text}[],figure?,figureAlt?,points?}} p.q
 * @param {number} [p.number]       question number shown in the heading
 * @param {string|null} [p.selected] currently chosen value
 * @param {(value)=>void} [p.onChange]
 * @param {boolean} [p.showIdk]     show "Je ne sais pas" (exam)
 * @param {{answer:string, chosen?:string|null}} [p.reveal] show right/wrong colours (read-only)
 * @param {Node[]} [p.extraHead]    extra nodes in the heading (e.g. report button)
 */
export function questionView({ q, number, selected = null, onChange, showIdk = false, reveal = null, extraHead = [], headingTag = 'h2' }) {
  const groupName = nextId(`q-${q.id}`);
  const headingId = nextId('qh');
  const disabled = !!reveal;

  const optionEl = (value, text, index, isIdk = false) => {
    const input = h('input', { type: 'radio', name: groupName, value, checked: selected === value, disabled });
    if (onChange && !disabled) input.addEventListener('change', () => onChange(value));
    const cls = ['option', isIdk && 'idk'];
    if (reveal) {
      if (value === reveal.answer) cls.push('is-correct');
      else if (value === (reveal.chosen ?? selected)) cls.push('is-wrong');
    }
    return h('label', { class: cls, 'aria-disabled': disabled ? 'true' : undefined },
      input,
      h('span', { class: 'letter', 'aria-hidden': 'true' }, isIdk ? '?' : LETTERS[index]),
      isIdk ? h('span', { class: 'option-text' }, t('exam.idk')) : mathEl('span', text, { class: 'option-text' }),
      reveal && value === reveal.answer ? icon('check', { label: t('result.correctAnswer') }) : null);
  };

  return h('article', { class: 'card question-card', id: `question-${q.id}`, 'aria-labelledby': headingId },
    h('div', { class: 'question-head' },
      h(headingTag, { id: headingId }, number ? t('exam.question', { n: number }) : ''),
      q.points ? badge(t('common.points', { count: q.points }), 'primary') : null,
      ...extraHead),
    mathEl('div', q.text, { class: 'question-text' }),
    q.figure ? figure(q.figure, q.figureAlt) : null,
    h('fieldset', { class: 'options', 'aria-labelledby': headingId },
      h('legend', { class: 'visually-hidden' }, t('practice.choose')),
      q.options.map((o, i) => optionEl(o.id, o.text, i)),
      showIdk ? optionEl(IDK, '', 0, true) : null));
}

/** Step-by-step explanation list. */
export function explanationSteps(steps = []) {
  return h('ol', { class: 'steps' }, steps.map((s) => mathEl('li', s)));
}
