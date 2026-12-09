// ENTRAÎNEMENT — the chapter list of a level (#/niveau/:f/:n/entrainement).
// All the practice chapters of the level, in chapter order. There is NO semester
// in the site: the "semestre" field of a chapter is information, it sorts nothing.
// A locked level → « Bientôt disponible » page; a locked chapter is listed with a
// padlock and cannot be opened (one chapter is opened by src/screens/training.js).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { badge, notice, emptyState } from '../ui/components.js';
import { isLocked } from '../lib/courses.js';
import { breadcrumb, label } from './courses.js';
import { levelInfo, niveauChapters, niveauHref } from './niveau.js';
import { soonPage } from './soon.js';
import { loadDevoirs } from './devoirs.js';
import { visibleDevoirs } from '../lib/devoirs.js';

let currentTitle = '';
export function title() { return currentTitle; }

export async function render({ params }) {
  const { f, n } = params;
  const { niv } = await levelInfo(f, n);
  currentTitle = `${t('training.title')} · ${label(niv.label)}`;
  if (isLocked(niv)) return soonPage({ titleText: label(niv.label) });
  const chapters = await niveauChapters(f, niv);
  const devoirs = visibleDevoirs(await loadDevoirs().catch(() => []), n);
  return h('div', { class: 'container stack-lg' },
    breadcrumb([
      { label: t('common.home'), href: '#/' },
      { label: label(niv.label), href: niveauHref(f, n) },
      { label: t('training.title') },
    ]),
    h('div', null, h('h1', null, t('training.title')), h('p', { class: 'muted' }, label(niv.label))),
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
