// "Mes cours" card on the home screen: overall progress, continue where
// I stopped, paragraphs marked "Pas compris" to review. Device only.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { card, progressBar, button } from '../ui/components.js';
import { loadAllLessons } from './repo.js';
import { loadProgress, overallProgress, toReview, lessonKey } from './progress.js';

/** Returns the card, or null when the student has not started any course. */
export async function courseProgressCard() {
  const p = loadProgress();
  const started = Object.keys(p.paragraphs).length || Object.keys(p.exercises).length || p.lastLesson;
  if (!started) return null;
  let lessons = [];
  try { lessons = await loadAllLessons(); } catch { return null; }
  const items = lessons.map(({ mat, chapter, entry, lesson }) => {
    const [f, n, m] = mat.key.split('/');
    return { key: lessonKey(f, n, m, chapter.id, entry.id), lesson, href: `#/lesson/${f}/${n}/${m}/${chapter.id}/${entry.id}` };
  });
  const totals = overallProgress(p, items);
  const byKey = new Map(items.map((it) => [it.key, it]));
  const last = p.lastLesson && byKey.get(p.lastLesson.key);

  const review = toReview(p).slice(0, 4).map(({ key }) => {
    const [lk, pid] = key.split('#');
    const it = byKey.get(lk);
    const para = it?.lesson.paragraphs.find((x) => x.id === pid);
    return it && para ? h('li', null, h('a', { class: 'lesson-link', href: it.href },
      h('span', { class: 'toc-mark not_understood', 'aria-hidden': 'true' }, '?'),
      h('span', { class: 'grow' }, `§${para.number} ${para.title}`, h('small', { class: 'muted', style: { display: 'block' } }, it.lesson.title)),
      icon('arrowRight'))) : null;
  }).filter(Boolean);

  const bar = progressBar({ label: t('courses.understoodLabel'), max: totals.paragraphs });
  bar.update(totals.understood, totals.paragraphs);

  return card(h('div', { class: 'stack' },
    bar,
    h('p', { class: 'muted' }, t('courses.homeStats', { solved: totals.solved, exercises: totals.exercises, started: totals.started, lessons: totals.lessons })),
    last ? button(`${t('courses.continue')} : ${last.lesson.title}`, { variant: 'primary', iconEnd: 'arrowRight', href: last.href }) : null,
    review.length ? h('div', null, h('h3', { class: 'card-title' }, icon('alert'), t('courses.toReview')), h('ul', { class: 'lesson-list' }, review)) : null),
  { title: t('courses.homeProgressTitle'), titleIcon: 'trend', className: 'home-progress' });
}

/**
 * « Mon entraînement » card: Sous-parties done, last scores and « Reprendre »
 * (the last unfinished session). Device only. Null when nothing started.
 */
export async function practiceProgressCard() {
  const p = loadProgress();
  const done = Object.entries(p.practice || {});
  const last = p.lastPractice && p.sessions?.[p.lastPractice.key] ? p.lastPractice : null;
  if (!done.length && !last) return null;
  const ok = done.reduce((s, [, r]) => s + r.last.ok, 0);
  const total = done.reduce((s, [, r]) => s + r.last.total, 0);
  return card(h('div', { class: 'stack-sm' },
    h('p', null, t('training.homeStats', { count: done.length, ok, total })),
    last ? button(`${t('training.resume')} : ${last.title}`, { variant: 'primary', iconEnd: 'arrowRight', href: last.href }) : null),
  { title: t('training.homeTitle'), titleIcon: 'trend', className: 'home-progress' });
}
