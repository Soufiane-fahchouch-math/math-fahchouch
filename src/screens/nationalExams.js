// BAC-STYLE PAPERS BY YEAR (#/examens): the teacher's OWN original papers,
// written in the style of the baccalauréat. Only entries of
// courses/examens/catalog.json that are published AND whose right to publish
// is clear (isExamPublishable) are shown. Official ministry papers are not
// published (copyright).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { card, notice } from '../ui/components.js';
import { isExamPublishable } from '../lib/courses.js';
import { loadExamCatalog } from '../courses/repo.js';
import { breadcrumb } from './courses.js';

export function title() { return t('exams.title'); }

export async function render() {
  let cat = { exams: [] };
  try { cat = await loadExamCatalog(); } catch { /* not available offline yet */ }
  const visible = (cat.exams || []).filter(isExamPublishable);
  const years = [...new Set(visible.map((e) => e.year))].sort((a, b) => b - a);

  const item = (e) => h('li', null,
    h('a', { class: 'lesson-link', href: `#/sujet/${e.year}/${e.id}` },
      icon('file'),
      h('span', { class: 'grow' }, e.title,
        h('small', { class: 'muted', style: { display: 'block' } }, `${e.niveau.toUpperCase()} · ${t(`exams.session.${e.session}`)}`)),
      icon('arrowRight')));

  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('courses.title'), href: '#/courses' }, { label: t('exams.title') }]),
    h('div', null, h('h1', null, t('exams.title')), h('p', { class: 'muted' }, t('exams.intro'))),
    notice(t('exams.notOfficial'), 'info', 'info'),
    years.length
      ? years.map((y) => card(h('ul', { class: 'lesson-list' }, visible.filter((e) => e.year === y).map(item)), { title: String(y), titleIcon: 'calendar' }))
      : notice(t('exams.preparing'), 'info', 'calendar'));
}
