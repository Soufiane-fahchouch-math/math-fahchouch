// SEMESTER
//   #/niveau/:f/:n/:s               two cards: Entraînement (open) · Contrôle 🔒 (demo code only)
//   #/niveau/:f/:n/:s/entrainement  practice chapters of this semester (field "semestre" in index.json)
// Locked level or semester → « Bientôt disponible » page; a locked chapter is listed with a padlock and cannot be opened.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { badge, notice, emptyState } from '../ui/components.js';
import { loadMatiere } from '../courses/repo.js';
import { isLocked, isControleLocked, chaptersOfSemestre } from '../lib/courses.js';
import { breadcrumb, label } from './courses.js';
import { levelInfo } from './niveau.js';
import { soonPage } from './soon.js';
import { loadDevoirs } from './devoirs.js';
import { visibleDevoirs } from '../lib/devoirs.js';

let currentTitle = '';
export function title() { return currentTitle; }

/** Practice chapters of a semester, all matières of the level: [{ matiere, chapter }] */
export async function semesterChapters(f, niv, s) {
  const lists = await Promise.all((niv.matieres || []).map(async (m) => {
    const idx = await loadMatiere(f, niv.id, m.id).catch(() => null);
    return chaptersOfSemestre(idx, s).map((chapter) => ({ matiere: m, chapter }));
  }));
  return lists.flat();
}

export const semesterHref = (f, n, s) => `#/niveau/${f}/${n}/${s}`;

async function renderCards({ f, n, s }, niv, sem) {
  const chapters = await semesterChapters(f, niv, s);
  // A chapter with "locked": true is not offered: if every chapter is locked, the card stays closed.
  const open = chapters.filter(({ chapter }) => !isLocked(chapter));
  const crumbs = [{ label: t('common.home'), href: '#/' }, { label: label(niv.label), href: `#/niveau/${f}/${n}` }, { label: label(sem.label) }];
  const train = open.length
    ? h('a', { class: 'card card-lg card-link entry card-hero hero-card', href: `${semesterHref(f, n, s)}/entrainement` },
      h('span', { class: 'icon-tile' }, icon('target')),
      h('h2', null, t('level.trainTitle')),
      h('p', null, t('level.trainText')),
      h('span', { class: 'btn btn-primary' }, t('level.trainCta'), icon('arrowRight')))
    : h('div', { class: 'card card-lg entry is-disabled', 'aria-disabled': 'true' },
      h('span', { class: 'icon-tile' }, icon('target')),
      h('h2', null, t('level.trainTitle')),
      h('p', null, t('level.soonText')),
      badge(t('level.soon'), '', 'calendar'));
  return h('div', { class: 'container stack-lg' },
    breadcrumb(crumbs),
    h('div', null, h('h1', null, label(sem.label)), h('p', { class: 'muted' }, label(niv.label))),
    h('div', { class: 'grid-2 home-entries' },
      train,
      isControleLocked(sem)
        ? h('div', { class: 'card card-lg entry is-disabled', 'aria-disabled': 'true' },
          h('span', { class: 'icon-tile accent' }, icon('lock')),
          h('h2', null, t('level.examTitle')),
          h('p', null, t('level.soonText')),
          badge(t('level.soon'), '', 'lock'))
        : h('a', { class: 'card card-lg card-link entry', href: `#/controle/${f}/${n}/${s}` },
          h('span', { class: 'icon-tile accent' }, icon('lock')),
          h('h2', null, t('level.examTitle'), ' ', badge(t('level.demo'), 'warning')),
          h('p', null, t('level.examText')),
          h('span', { class: 'btn btn-outline' }, t('level.examCta'), icon('arrowRight')))));
}

async function renderTraining({ f, n, s }, niv, sem) {
  const chapters = await semesterChapters(f, niv, s);
  const devoirs = visibleDevoirs(await loadDevoirs().catch(() => []), n);
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label), href: `#/niveau/${f}/${n}` }, { label: label(sem.label), href: semesterHref(f, n, s) }, { label: t('training.title') }]),
    h('div', null, h('h1', null, t('training.title')), h('p', { class: 'muted' }, `${label(sem.label)} · ${label(niv.label)}`)),
    notice(t('training.intro'), 'info', 'target'),
    chapters.length
      ? h('div', { class: 'stack' }, chapters.map(({ matiere, chapter }) => (isLocked(chapter)
        // Locked chapter: a padlock and « Bientôt disponible », no link, nothing to open.
        ? h('div', { class: 'card course-card is-disabled', 'aria-disabled': 'true' },
          h('span', { class: 'icon-tile' }, icon('lock')),
          h('div', { class: 'grow' }, h('h3', null, label(chapter.title)), h('p', { class: 'muted' }, label(matiere.label), ' · ', t('level.chapterLocked'))),
          badge(t('level.soon'), '', 'lock'))
        : h('a', { class: 'card card-link course-card', href: `#/entrainement/${f}/${n}/${matiere.id}/${chapter.id}` },
          h('span', { class: 'icon-tile' }, String(chapter.number)),
          h('div', { class: 'grow' }, h('h3', null, label(chapter.title)), h('p', { class: 'muted' }, label(matiere.label), ' · ', t('training.parts', { count: (chapter.lessons || []).length }))),
          icon('arrowRight')))))
      : emptyState(t('training.soon'), 'calendar'),
    devoirs.length ? h('a', { class: 'card card-link course-card', href: '#/devoirs' },
      h('span', { class: 'icon-tile accent' }, icon('calendar')),
      h('div', { class: 'grow' }, h('h3', null, t('devoirs.title')), h('p', { class: 'muted' }, t('devoirs.intro'))),
      icon('arrowRight')) : null);
}

export async function render({ params }) {
  const { f, n, s } = params;
  const { niv, sem } = await levelInfo(f, n, s);
  currentTitle = `${label(sem.label)} · ${label(niv.label)}`;
  if (isLocked(niv) || isLocked(sem)) return soonPage({ titleText: `${label(niv.label)} · ${label(sem.label)}` });
  return /\/entrainement\/?$/.test(location.hash.split('?')[0]) ? renderTraining(params, niv, sem) : renderCards(params, niv, sem);
}
