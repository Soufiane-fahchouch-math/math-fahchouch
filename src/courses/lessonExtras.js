// Extra controls of the lesson page, kept apart so features can be added
// without touching lesson.js:
//   paragraphControls  → under each §: "Compris" / "Pas compris" (B5)
//   lessonProgressBar  → lesson header: § understood / total (B5)
//   tocMark            → ✓ / ? next to each § in the table of contents (B5)
//   lessonHeaderExtras → lesson header buttons (B7: favorite)
// Progress lives on the device only (src/courses/progress.js).
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { progressBar } from '../ui/components.js';
import { loadProgress, updateProgress, setParagraphState, lessonProgress, itemKey, UNDERSTOOD, NOT_UNDERSTOOD } from './progress.js';

export const PROGRESS_EVENT = 'mcf:progress';
const emit = () => window.dispatchEvent(new Event(PROGRESS_EVENT));

/** Runs update() now and on every progress change, until el leaves the page. */
function live(el, update) {
  update();
  const fn = () => {
    if (!el.isConnected) { window.removeEventListener(PROGRESS_EVENT, fn); return; }
    update();
  };
  window.addEventListener(PROGRESS_EVENT, fn);
  return el;
}

/** "Ce paragraphe : [Compris] [Pas compris]" — clicking the active one again clears it. */
export function paragraphControls(lessonK, paragraph) {
  const key = itemKey(lessonK, paragraph.id);
  const wrap = h('div', { class: 'para-state', role: 'group', 'aria-label': t('courses.paraState') });

  function render() {
    const state = loadProgress().paragraphs[key]?.state || null;
    const btn = (value, label, ic) => h('button', {
      type: 'button',
      class: ['btn btn-sm', state === value ? (value === UNDERSTOOD ? 'btn-accent' : 'btn-danger') : 'btn-outline'],
      'aria-pressed': String(state === value),
      onClick: () => { updateProgress((p) => setParagraphState(p, key, value)); render(); emit(); },
    }, icon(ic), label);
    clear(wrap).append(
      h('span', { class: 'muted' }, t('courses.paraState')),
      btn(UNDERSTOOD, t('courses.understood'), 'check'),
      btn(NOT_UNDERSTOOD, t('courses.notUnderstood'), 'alert'));
  }
  render();
  return wrap;
}

/** Lesson progress bar (§ understood / total), refreshed on every change. */
export function lessonProgressBar(lessonK, lesson) {
  const bar = progressBar({ label: t('courses.understoodLabel'), max: (lesson.paragraphs || []).length });
  return live(bar, () => bar.update(lessonProgress(loadProgress(), lessonK, lesson).understood));
}

/** Small mark for the table of contents chip of a §. */
export function tocMark(lessonK, paragraph) {
  const el = h('span', { class: 'toc-mark', 'aria-hidden': 'true' });
  return live(el, () => {
    const state = loadProgress().paragraphs[itemKey(lessonK, paragraph.id)]?.state;
    el.textContent = state === UNDERSTOOD ? '✓' : state === NOT_UNDERSTOOD ? '?' : '';
    el.className = `toc-mark ${state || ''}`;
  });
}

/** Buttons shown in the lesson header. */
export function lessonHeaderExtras(/* lessonKey, lesson, path */) {
  return [];
}
