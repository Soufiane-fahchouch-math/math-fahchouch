// SÉRIES D'EXERCICES (#/niveau/:f/:n/series): the exercise sheets, chapter by chapter.
// Data only: "series": { "items": [...] } on the level in courses/catalog.json
// (docs/GUIDE_COURS.md). Locked or empty → « Bientôt disponible ».
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { isLocked, seriesItems } from '../lib/courses.js';
import { breadcrumb, label } from './courses.js';
import { levelInfo, niveauChapters, niveauHref } from './niveau.js';
import { soonPage } from './soon.js';
import { reportNote } from '../ui/trainingRunner.js';

let currentTitle = '';
export function title() { return currentTitle; }

const pdf = (path, text, variant = 'btn-outline') => h('a', { class: ['btn btn-sm', variant], href: `courses/${path}`, target: '_blank', rel: 'noopener' }, icon('file'), text);

export async function render({ params }) {
  const { f, n } = params;
  const { niv } = await levelInfo(f, n);
  currentTitle = t('level.seriesTitle');
  const items = isLocked(niv) ? [] : seriesItems(niv);
  if (!items.length) return soonPage({ titleText: currentTitle });
  // Chapter order; a series of a locked chapter is not shown.
  const groups = (await niveauChapters(f, niv))
    .filter(({ chapter }) => !isLocked(chapter))
    .map(({ chapter }) => ({ chapter, list: items.filter((it) => it.chapter === chapter.id) }))
    .filter((g) => g.list.length);
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label), href: niveauHref(f, n) }, { label: currentTitle }]),
    h('h1', null, currentTitle),
    groups.map(({ chapter, list }) => h('section', { class: 'stack' },
      h('h2', null, label(chapter.title)),
      list.map((it) => h('div', { class: 'card stack-sm' },
        h('h3', null, label(it.title)),
        h('div', { class: 'row' }, pdf(it.file, t('level.seriesOpen')),
          it.correction ? pdf(it.correction, t('level.seriesCorrection'), 'btn-ghost') : null),
        reportNote(label(it.title)))))));
}
