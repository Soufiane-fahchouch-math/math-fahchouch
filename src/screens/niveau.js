// LEVEL (#/niveau/:f/:n): the two things a student can do at this level.
//   • Entraînement → #/niveau/:f/:n/entrainement (all the chapters of the level, in order)
//   • Contrôle 🔒  → #/controle/:f/:n (demo code only)
//     …replaced by a « Devoir maison » card when resources/catalog.json has a
//     non-demo devoir with "featured": true for this level (opens its PDF).
// There is NO semester in the site: a level lists all its chapters directly.
// Locks are data: "locked": true on a level in courses/catalog.json closes the level,
// "controleLocked": true closes only its Contrôle card.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime } from '../i18n/i18n.js';
import { badge } from '../ui/components.js';
import { loadCatalog, loadMatiere } from '../courses/repo.js';
import { isLocked, isControleLocked, chaptersOfNiveau } from '../lib/courses.js';
import { breadcrumb, label } from './courses.js';
import { soonPage } from './soon.js';
import { loadResourcesCatalog } from './resources.js';
import { featuredDevoir, endOfDay } from '../lib/resources.js';

/** « Devoir maison » card: title, due date, button that opens the PDF (subject only). */
function devoirCard(d) {
  const href = d.file ? `resources/${d.file}` : d.url;
  return h('a', { class: 'card card-lg card-link entry', href, target: '_blank', rel: 'noopener' },
    h('span', { class: 'icon-tile accent' }, icon('eye')),
    h('h2', null, t('level.devoirTitle')),
    h('p', null, h('strong', null, d.title)),
    h('p', { class: 'muted' }, t('level.devoirDue', { date: formatDateTime(endOfDay(d.dueDate), { dateStyle: 'long' }) })),
    h('span', { class: 'btn btn-outline' }, t('level.devoirCta'), icon('arrowRight')));
}

let currentTitle = '';
export function title() { return currentTitle; }

/** Level from the catalog (throws not_found if unknown). */
export async function levelInfo(f, n) {
  const cat = await loadCatalog();
  const fil = (cat.filieres || []).find((x) => x.id === f);
  const niv = fil?.niveaux?.find((x) => x.id === n);
  if (!niv) throw Object.assign(new Error('unknown level'), { code: 'not_found' });
  return { fil, niv };
}

export const niveauHref = (f, n) => `#/niveau/${f}/${n}`;

/** Practice chapters of the whole level, every matière: [{ matiere, chapter }] */
export async function niveauChapters(f, niv) {
  const lists = await Promise.all((niv.matieres || []).map(async (m) => {
    const idx = await loadMatiere(f, niv.id, m.id).catch(() => null);
    return chaptersOfNiveau(idx).map((chapter) => ({ matiere: m, chapter }));
  }));
  return lists.flat();
}

/** A card that opens (link) or, when locked, a padlocked non-clickable block. */
export function lockableCard({ locked, href, iconName, titleText, text, hero = false }) {
  if (locked) {
    return h('div', { class: 'card card-lg entry is-disabled is-locked', 'aria-disabled': 'true' },
      h('span', { class: 'icon-tile' }, icon('lock')),
      h('h2', null, titleText),
      h('p', null, t('level.lockedText')),
      badge(t('level.soon'), '', 'lock'));
  }
  return h('a', { class: ['card card-lg card-link entry', hero && 'card-hero hero-card'], href },
    h('span', { class: 'icon-tile' }, icon(iconName)),
    h('h2', null, titleText),
    text ? h('p', null, text) : null,
    h('span', { class: ['btn', hero ? 'btn-primary' : 'btn-outline'] }, t('level.open'), icon('arrowRight')));
}

export async function render({ params }) {
  const { f, n } = params;
  const { niv } = await levelInfo(f, n);
  currentTitle = label(niv.label);
  if (isLocked(niv)) return soonPage({ titleText: label(niv.label) });
  const chapters = await niveauChapters(f, niv);
  const devoir = await loadResourcesCatalog().then((cat) => featuredDevoir(cat, f, n)).catch(() => null);
  // A chapter with "locked": true is not offered: if every chapter is locked, the card stays closed.
  const open = chapters.filter(({ chapter }) => !isLocked(chapter));
  const train = open.length
    ? h('a', { class: 'card card-lg card-link entry card-hero hero-card', href: `${niveauHref(f, n)}/entrainement` },
      h('span', { class: 'icon-tile' }, icon('target')),
      h('h2', null, t('level.trainTitle')),
      h('p', null, t('level.trainText')),
      h('span', { class: 'btn btn-primary' }, t('level.trainCta'), icon('arrowRight')))
    : h('div', { class: 'card card-lg entry is-disabled', 'aria-disabled': 'true' },
      h('span', { class: 'icon-tile' }, icon('target')),
      h('h2', null, t('level.trainTitle')),
      h('p', null, t('level.trainSoonText')),
      badge(t('level.soon'), '', 'calendar'));
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label) }]),
    h('div', null, h('h1', null, label(niv.label)), h('p', { class: 'muted' }, t('level.chooseMode'))),
    h('div', { class: 'grid-2 home-entries' },
      train,
      devoir ? devoirCard(devoir) : isControleLocked(niv)
        ? h('div', { class: 'card card-lg entry is-disabled', 'aria-disabled': 'true' },
          h('span', { class: 'icon-tile accent' }, icon('lock')),
          h('h2', null, t('level.examTitle')),
          h('p', null, t('level.examSoonText')),
          badge(t('level.soon'), '', 'lock'))
        : h('a', { class: 'card card-lg card-link entry', href: `#/controle/${f}/${n}` },
          h('span', { class: 'icon-tile accent' }, icon('lock')),
          h('h2', null, t('level.examTitle'), ' ', badge(t('level.demo'), 'warning')),
          h('p', null, t('level.examText')),
          h('span', { class: 'btn btn-outline' }, t('level.examCta'), icon('arrowRight')))));
}
