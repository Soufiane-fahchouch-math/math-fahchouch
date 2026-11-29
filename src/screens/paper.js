// BAC-STYLE PAPER (#/sujet/:year/:id): the teacher's own original paper,
// in the style of the baccalauréat (NOT an official ministry paper).
// Exercises = statement + QCM (hint → validate → detailed correction).
// Optional countdown for practice (information only, nothing is graded
// on a server). Results stay on the device. Works offline once cached.
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, badge, notice, card, timerChip, fontSizeControl } from '../ui/components.js';
import { mathEl } from '../ui/math.js';
import { renderBlocks } from '../ui/courseBlocks.js';
import { qcmCard } from '../ui/qcmCard.js';
import { paperStats, isExamPublishable } from '../lib/courses.js';
import { formatDuration, timerLevel } from '../lib/timer.js';
import { loadExamCatalog, loadPaper } from '../courses/repo.js';
import { loadProgress, updateProgress, recordExercise, itemKey } from '../courses/progress.js';
import { breadcrumb } from './courses.js';

let currentTitle = '';
export function title() { return currentTitle || t('exams.title'); }

export async function render({ params, onCleanup }) {
  const year = Number(params.year);
  const cat = await loadExamCatalog();
  const entry = (cat.exams || []).find((e) => e.id === params.id && e.year === year);
  if (!entry || !isExamPublishable(entry)) throw Object.assign(new Error('paper not available'), { code: 'not_found' });
  const paper = await loadPaper(entry.file);
  currentTitle = paper.title;
  const key = `examens/${paper.id}`;
  const stats = paperStats(paper);
  const allQ = paper.exercises.flatMap((ex) => ex.questions.map((q) => itemKey(key, q.id)));

  // live score (device only)
  const score = h('p', { class: 'paper-score', 'aria-live': 'polite' });
  const updateScore = () => {
    const p = loadProgress();
    const ok = allQ.filter((k) => p.exercises[k]?.ok).length;
    score.textContent = t('exams.score', { ok, total: allQ.length });
  };
  updateScore();

  // optional practice countdown (UX only)
  const timerBox = h('div', { class: 'row' });
  let timerId = null;
  const startTimer = () => {
    const chip = timerChip();
    const end = Date.now() + (paper.durationMinutes || 60) * 60_000;
    const tick = () => {
      const ms = Math.max(0, end - Date.now());
      chip.update(formatDuration(ms), timerLevel(ms), t('exam.timeLeftAria', { time: formatDuration(ms) }));
      if (ms === 0) { clearInterval(timerId); timerBox.append(notice(t('exams.timeUp'), 'warning', 'clock')); }
    };
    clear(timerBox).append(chip, button(t('exams.stopTimer'), { variant: 'ghost', size: 'sm', iconName: 'x', onClick: () => { clearInterval(timerId); clear(timerBox).append(startBtn()); } }));
    tick();
    timerId = setInterval(tick, 500);
  };
  const startBtn = () => button(t('exams.startTimer', { n: paper.durationMinutes || 60 }), { variant: 'outline', size: 'sm', iconName: 'clock', onClick: startTimer });
  timerBox.append(startBtn());
  onCleanup(() => clearInterval(timerId));

  const progress = loadProgress();
  const exercise = (ex) => card(h('div', { class: 'stack' },
    ex.statement?.length ? renderBlocks(ex.statement) : null,
    ex.questions.map((q, i) => qcmCard(q, i + 1, {
      heading: t('exam.question', { n: i + 1 }),
      previous: progress.exercises[itemKey(key, q.id)],
      onResult: (ok) => { updateProgress((p) => recordExercise(p, itemKey(key, q.id), ok)); updateScore(); },
    }))),
  { title: `${t('exams.exercise', { n: ex.number })} · ${ex.title}${ex.points ? ` (${t('common.points', { count: ex.points })})` : ''}`, titleIcon: 'pencil', className: 'paper-exercise' });

  return h('div', { class: 'container stack-lg paper-page' },
    breadcrumb([{ label: t('courses.title'), href: '#/courses' }, { label: t('exams.title'), href: '#/examens' }, { label: paper.title }]),
    h('header', { class: 'stack-sm', lang: paper.language },
      h('div', { class: 'row between' }, h('p', { class: 'muted' }, `${paper.niveau.toUpperCase()} · ${paper.year}`), fontSizeControl()),
      mathEl('h1', paper.title),
      notice(t('exams.notOfficial'), 'info', 'info'),
      paper.review?.status !== 'approved' ? notice(t('courses.draft'), 'warning', 'pencil') : null,
      h('div', { class: 'row' },
        badge(t('exams.exercises', { count: stats.exercises }), 'primary'),
        badge(t('courses.exercises', { count: stats.questions }), 'accent'),
        paper.durationMinutes ? badge(t('courses.minutes', { n: paper.durationMinutes }), '', 'clock') : null),
      paper.instructions?.length ? h('ul', { class: 'course-list' }, paper.instructions.map((it) => mathEl('li', it))) : null,
      timerBox),
    h('div', { class: 'stack-lg', lang: paper.language }, paper.exercises.map(exercise)),
    card(h('div', { class: 'row between' }, score, button(t('exams.backToList'), { variant: 'ghost', iconName: 'arrowLeft', href: '#/examens' })), { className: 'paper-summary' }));
}
