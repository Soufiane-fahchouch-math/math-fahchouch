// COURSES — home (#/courses) and one matière (#/courses/:f/:n/:m).
// Everything comes from courses/*.json: a new subject or level appears
// here as soon as its files exist (no code change).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, getLang } from '../i18n/i18n.js';
import { card, badge, emptyState, notice } from '../ui/components.js';
import { listMatieres } from '../lib/courses.js';
import { loadCatalog, loadMatiere, loadLesson, findMatiere, prefetchAllCourses } from '../courses/repo.js';
import { loadProgress, lessonProgress, lessonKey } from '../courses/progress.js';

export const label = (obj) => obj?.[getLang()] || obj?.fr || '';

export function title(ctx) { return ctx.params.m ? t('courses.title') : t('courses.title'); }

export function breadcrumb(items) {
  return h('nav', { class: 'breadcrumb', 'aria-label': t('courses.breadcrumb') },
    h('ol', null, items.map((it, i) => h('li', null,
      it.href && i < items.length - 1 ? h('a', { href: it.href }, it.label) : h('span', { 'aria-current': i === items.length - 1 ? 'page' : undefined }, it.label)))));
}

function offlineStatus() {
  const el = h('p', { class: 'muted offline-status', role: 'status' }, icon('cloudOff'), ' ', t('courses.offlinePreparing'));
  if (!navigator.onLine) {
    el.replaceChildren(icon('wifiOff'), ' ', t('courses.offlineMode'));
    return el;
  }
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
  idle(async () => {
    const r = await prefetchAllCourses();
    el.replaceChildren(icon(r.cached ? 'cloudCheck' : 'cloudOff'), ' ', r.cached ? t('courses.offlineReady') : t('courses.offlineUnavailable'));
  });
  return el;
}

async function renderHome() {
  const cat = await loadCatalog();
  const mats = listMatieres(cat);
  const indexes = await Promise.all(mats.map((x) => {
    const [f, n, m] = x.key.split('/');
    return loadMatiere(f, n, m).catch(() => null);
  }));

  const sections = cat.filieres.map((fil) => h('section', { class: 'stack' },
    h('h2', null, label(fil.label)),
    h('div', { class: 'grid-2' }, mats.map((x, i) => ({ x, idx: indexes[i] })).filter(({ x }) => x.filiere.id === fil.id).map(({ x, idx }) => {
      const courseChapters = (idx?.chapters || []).filter((ch) => ch.mode !== 'entrainement');
      const chapters = courseChapters.length;
      const lessons = courseChapters.reduce((s, c) => s + (c.lessons || []).length, 0);
      return h('a', { class: 'card card-link course-card', href: `#/courses/${x.key}` },
        h('span', { class: 'icon-tile' }, x.matiere.icon || '∑'),
        h('div', { class: 'grow' },
          h('h3', null, label(x.matiere.label)),
          h('p', { class: 'muted' }, label(x.niveau.label)),
          h('div', { class: 'row' }, chapters
            ? [badge(t('courses.chapters', { count: chapters }), 'primary'), badge(t('courses.lessons', { count: lessons }), 'accent')]
            : badge(t('courses.comingSoon')))),
        icon('arrowRight'));
    }))));

  return h('div', { class: 'container stack-lg' },
    h('div', null, h('h1', null, t('courses.title')), h('p', { class: 'muted' }, t('courses.intro'))),
    offlineStatus(),
    h('a', { class: 'search-box search-link', href: '#/search' }, icon('zoom'), h('span', { class: 'muted' }, t('search.placeholder'))),
    ...sections,
    h('a', { class: 'card card-link course-card', href: '#/examens' },
      h('span', { class: 'icon-tile accent' }, icon('calendar')),
      h('div', { class: 'grow' }, h('h3', null, t('exams.title')), h('p', { class: 'muted' }, t('exams.intro'))),
      icon('arrowRight')));
}

async function renderMatiere({ f, n, m }) {
  const [mat, idx] = await Promise.all([findMatiere(f, n, m), loadMatiere(f, n, m)]);
  // Practice chapters (mode « entrainement ») live in #/entrainement, not here.
  const chapters = (idx.chapters || []).filter((ch) => ch.mode !== 'entrainement').sort((a, b) => a.number - b.number);
  const progress = loadProgress();
  const pct = new Map();
  await Promise.all(chapters.flatMap((ch) => (ch.lessons || []).map(async (l) => {
    try {
      const lesson = await loadLesson(f, n, m, l.file);
      pct.set(`${ch.id}/${l.id}`, lessonProgress(progress, lessonKey(f, n, m, ch.id, l.id), lesson));
    } catch { /* not cached offline */ }
  })));

  const chapterCard = (ch) => card(h('div', { class: 'stack-sm' },
    h('ol', { class: 'lesson-list' }, (ch.lessons || []).map((l) => h('li', null,
      h('a', { class: 'lesson-link', href: `#/lesson/${f}/${n}/${m}/${ch.id}/${l.id}` },
        h('span', { class: 'lesson-num' }, String(l.number ?? '')),
        h('span', { class: 'grow' }, label(l.title)),
        pct.get(`${ch.id}/${l.id}`)?.understood ? badge(t('courses.percentUnderstood', { n: pct.get(`${ch.id}/${l.id}`).percent }), 'success') : null,
        icon('arrowRight'))))),
    ch.fiche ? h('a', { class: 'btn btn-outline btn-sm', href: `#/fiche/${f}/${n}/${m}/${ch.id}` }, icon('file'), t('courses.fiche')) : null),
  { title: `${t('courses.chapter', { n: ch.number })} · ${label(ch.title)}`, titleIcon: 'book', attrs: { id: `chapter-${ch.id}` } });

  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('courses.title'), href: '#/courses' }, { label: label(mat.niveau.label) }]),
    h('div', null, h('h1', null, label(mat.matiere.label)), h('p', { class: 'muted' }, `${label(mat.filiere.label)} · ${label(mat.niveau.label)}`)),
    chapters.length ? h('div', { class: 'stack' }, chapters.map(chapterCard)) : emptyState(t('courses.comingSoonText'), 'calendar'),
    !navigator.onLine ? notice(t('courses.offlineMode'), 'info', 'wifiOff') : null);
}

export async function render({ params }) {
  return params.m ? renderMatiere(params) : renderHome();
}
