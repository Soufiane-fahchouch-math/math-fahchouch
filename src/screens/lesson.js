// LESSON PAGE (#/lesson/:f/:n/:m/:c/:l): paragraphs (§) with course blocks,
// and under each § its QCM exercises (hint → validate → detailed correction).
// Works offline once the course files are cached.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, badge, notice, fontSizeControl } from '../ui/components.js';
import { mathEl } from '../ui/math.js';
import { renderBlocks } from '../ui/courseBlocks.js';
import { qcmCard } from '../ui/qcmCard.js';
import { lessonStats } from '../lib/courses.js';
import { findMatiere, loadMatiere, loadLesson } from '../courses/repo.js';
import { lessonKey, itemKey, loadProgress, updateProgress, recordExercise } from '../courses/progress.js';
import { breadcrumb, label } from './courses.js';
import { paragraphControls, lessonHeaderExtras, lessonProgressBar, tocMark } from '../courses/lessonExtras.js';

let currentTitle = '';
export function title() { return currentTitle || t('courses.title'); }

export async function render({ params, query }) {
  const { f, n, m, c, l } = params;
  const [mat, idx] = await Promise.all([findMatiere(f, n, m), loadMatiere(f, n, m)]);
  const chapter = (idx.chapters || []).find((ch) => ch.id === c);
  const entry = chapter?.lessons?.find((x) => x.id === l);
  if (!entry) throw Object.assign(new Error('lesson not found'), { code: 'not_found' });
  const lesson = await loadLesson(f, n, m, entry.file);
  const key = lessonKey(f, n, m, c, l);
  currentTitle = lesson.title;
  updateProgress((p) => { p.lastLesson = { key, title: lesson.title, at: Date.now() }; });
  const progress = loadProgress();
  const stats = lessonStats(lesson);
  lesson.paragraphs.forEach((p) => { p._lessonTitle = lesson.title; });

  // previous / next lesson in the whole matière
  const flat = (idx.chapters || []).flatMap((ch) => (ch.lessons || []).map((x) => ({ ch, x })));
  const pos = flat.findIndex((e) => e.ch.id === c && e.x.id === l);
  const link = (e) => (e ? `#/lesson/${f}/${n}/${m}/${e.ch.id}/${e.x.id}` : null);
  const prev = flat[pos - 1]; const next = flat[pos + 1];

  const toc = h('nav', { class: 'lesson-toc', 'aria-label': t('courses.contents') },
    lesson.paragraphs.map((p) => h('button', {
      type: 'button', class: 'toc-chip',
      onClick: () => document.getElementById(`para-${p.id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
    }, tocMark(key, p), `§${p.number} `, p.title)));

  const paragraph = (p) => {
    const exercises = p.exercises || [];
    return h('section', { class: 'card lesson-para', id: `para-${p.id}`, 'aria-labelledby': `para-h-${p.id}` },
      h('h2', { class: 'para-title', id: `para-h-${p.id}` }, h('span', { class: 'para-num' }, `§${p.number}`), mathEl('span', p.title)),
      lesson.mode === 'entrainement' ? null : renderBlocks(p.blocks || []),
      exercises.length ? h('div', { class: 'stack para-exercises' },
        h('h3', { class: 'card-title' }, icon('target'), t('courses.exercisesTitle'), badge(String(exercises.length), 'primary')),
        exercises.map((ex, i) => qcmCard(ex, i + 1, {
          previous: progress.exercises[itemKey(key, ex.id)],
          onResult: (ok) => updateProgress((pr) => recordExercise(pr, itemKey(key, ex.id), ok)),
        }))) : h('p', { class: 'muted' }, t('courses.noExercises')),
      paragraphControls(key, p));
  };

  if (query?.p) {
    // deep link from search / favorites: scroll to the paragraph once rendered
    setTimeout(() => document.getElementById(`para-${query.p}`)?.scrollIntoView({ block: 'start' }), 120);
  }
  return h('div', { class: 'container stack-lg lesson-page' },
    breadcrumb([
      { label: t('courses.title'), href: '#/courses' },
      { label: `${label(mat.matiere.label)} · ${label(mat.niveau.label)}`, href: `#/courses/${f}/${n}/${m}` },
      { label: `${t('courses.chapter', { n: chapter.number })} · ${label(chapter.title)}` },
    ]),
    h('header', { class: 'lesson-head stack-sm', lang: lesson.language },
      h('div', { class: 'row between' },
        h('p', { class: 'muted' }, t('courses.lesson', { n: entry.number ?? '' })),
        h('div', { class: 'row' }, ...lessonHeaderExtras(key, lesson, { f, n, m, c, l }), fontSizeControl())),
      mathEl('h1', lesson.title),
      lesson.review?.status !== 'approved' ? notice(t('courses.draft'), 'warning', 'pencil') : null,
      lesson.summary ? mathEl('p', lesson.summary, { class: 'muted' }) : null,
      h('div', { class: 'row' },
        badge(t('courses.paragraphs', { count: stats.paragraphs }), 'primary'),
        badge(t('courses.exercises', { count: stats.exercises }), 'accent'),
        lesson.estimatedMinutes ? badge(t('courses.minutes', { n: lesson.estimatedMinutes }), '', 'clock') : null),
      lessonProgressBar(key, lesson),
      lesson.objectives?.length ? h('div', { class: 'card card-flat' },
        h('h2', { class: 'card-title' }, icon('target'), t('courses.objectives')),
        h('ul', { class: 'course-list' }, lesson.objectives.map((o) => mathEl('li', o)))) : null,
      lesson.prerequisites?.length ? h('p', { class: 'muted' }, h('strong', null, `${t('courses.prerequisites')} : `), lesson.prerequisites.join(' · ')) : null,
      toc),
    h('div', { class: 'stack-lg', lang: lesson.language }, lesson.paragraphs.map(paragraph)),
    h('nav', { class: 'lesson-nav row between', 'aria-label': t('courses.lessonNav') },
      prev ? button(t('courses.previous'), { variant: 'outline', iconName: 'arrowLeft', href: link(prev) }) : h('span'),
      h('div', { class: 'row' },
        button(t('courses.backToChapters'), { variant: 'ghost', iconName: 'book', href: `#/courses/${f}/${n}/${m}` }),
        chapter.fiche ? button(t('courses.fiche'), { variant: 'ghost', iconName: 'file', href: `#/fiche/${f}/${n}/${m}/${c}` }) : null),
      next ? button(t('courses.next'), { variant: 'primary', iconEnd: 'arrowRight', href: link(next) }) : h('span')));
}
