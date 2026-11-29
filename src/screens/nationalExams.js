// NATIONAL EXAMS BY YEAR (#/examens) — STRUCTURE ONLY for now.
// Shows only entries of courses/examens/catalog.json that are published AND
// whose right to publish is clear (isExamPublishable). Ministry exams are not
// published until the teacher has decided about copyright.
import { h } from '../ui/dom.js';
import { t } from '../i18n/i18n.js';
import { card, badge, notice } from '../ui/components.js';
import { isExamPublishable } from '../lib/courses.js';
import { loadExamCatalog } from '../courses/repo.js';
import { breadcrumb } from './courses.js';

export function title() { return t('exams.title'); }

export async function render() {
  let cat = { exams: [] };
  try { cat = await loadExamCatalog(); } catch { /* not available offline yet */ }
  const visible = (cat.exams || []).filter(isExamPublishable);
  const years = [...new Set(visible.map((e) => e.year))].sort((a, b) => b - a);

  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('courses.title'), href: '#/courses' }, { label: t('exams.title') }]),
    h('div', null, h('h1', null, t('exams.title')), h('p', { class: 'muted' }, t('exams.intro'))),
    years.length
      ? years.map((y) => card(h('ul', { class: 'lesson-list' }, visible.filter((e) => e.year === y).map((e) => h('li', { class: 'lesson-link' },
        h('span', { class: 'grow' }, e.title, h('small', { class: 'muted', style: { display: 'block' } }, `${e.niveau.toUpperCase()} · ${t(`exams.session.${e.session}`)} · ${e.source?.name || ''}`)),
        badge(t('courses.comingSoon'))))), { title: String(y), titleIcon: 'calendar' }))
      : notice(t('exams.preparing'), 'info', 'calendar'));
}
