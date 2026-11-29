// CHAPTER SUMMARY SHEET (#/fiche/:f/:n/:m/:c): the essentials of a chapter
// on one page, printable (or "save as PDF" from the print dialog). Offline too.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, emptyState } from '../ui/components.js';
import { mathEl } from '../ui/math.js';
import { findMatiere, loadMatiere, loadFiche } from '../courses/repo.js';
import { breadcrumb, label } from './courses.js';

let currentTitle = '';
export function title() { return currentTitle || t('courses.fiche'); }

export async function render({ params }) {
  const { f, n, m, c } = params;
  const [mat, idx] = await Promise.all([findMatiere(f, n, m), loadMatiere(f, n, m)]);
  const chapter = (idx.chapters || []).find((ch) => ch.id === c);
  if (!chapter) throw Object.assign(new Error('chapter not found'), { code: 'not_found' });
  const crumbs = breadcrumb([
    { label: t('courses.title'), href: '#/courses' },
    { label: `${label(mat.matiere.label)} · ${label(mat.niveau.label)}`, href: `#/courses/${f}/${n}/${m}` },
    { label: `${t('courses.chapter', { n: chapter.number })} · ${label(chapter.title)}` },
  ]);
  if (!chapter.fiche) return h('div', { class: 'container stack-lg' }, crumbs, emptyState(t('courses.noFiche'), 'file'));

  const fiche = await loadFiche(f, n, m, chapter.fiche);
  currentTitle = fiche.title;
  return h('div', { class: 'container stack-lg fiche-page' },
    crumbs,
    h('div', { class: 'row between' },
      h('p', { class: 'muted' }, icon('file'), ' ', t('courses.fiche')),
      button(t('courses.print'), { variant: 'outline', size: 'sm', iconName: 'download', attrs: { class: 'no-print' }, onClick: () => window.print() })),
    mathEl('h1', fiche.title),
    h('div', { class: 'fiche-grid', lang: fiche.language || 'fr' }, fiche.sections.map((s) => h('section', { class: 'card fiche-section' },
      mathEl('h2', s.title, { class: 'card-title' }),
      h('ul', { class: 'course-list' }, s.items.map((it) => mathEl('li', it)))))),
    h('div', { class: 'row no-print' },
      (chapter.lessons || []).map((l) => button(label(l.title), { variant: 'ghost', size: 'sm', iconName: 'book', href: `#/lesson/${f}/${n}/${m}/${c}/${l.id}` }))));
}
