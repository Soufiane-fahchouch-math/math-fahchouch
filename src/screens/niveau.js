// LEVEL (#/niveau/:f/:n): three equal choices.
//   • Entraînement de cours → #/niveau/:f/:n/entrainement (all the chapters, in order)
//   • Séries d'exercices    → #/niveau/:f/:n/series
//   • Devoir                → #/niveau/:f/:n/devoir
// A choice with nothing to show is closed (« Bientôt disponible »), see levelChoices().
// The Contrôle demo has no card here any more; #/controle/:f/:n still works.
// There is NO semester in the site: a level lists all its chapters directly.
// Locks are data: "locked": true on a level or on its "series" in courses/catalog.json.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { loadCatalog, loadMatiere } from '../courses/repo.js';
import { isLocked, chaptersOfNiveau, levelChoices } from '../lib/courses.js';
import { breadcrumb, label } from './courses.js';
import { soonPage } from './soon.js';
import { loadResourcesCatalog } from './resources.js';
import { levelDevoirs } from '../lib/resources.js';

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

/** One numbered line of a list (home levels, level choices): a link, or when closed a
 *  non-clickable line with a padlock and « Bientôt disponible ». Drawn as « cahier » lines. */
export function levelLine({ locked, href, num, titleText, text }) {
  const body = [h('span', { class: 'line-num' }, num), h('span', { class: 'line-title' }, titleText), text ? h('span', { class: 'line-text' }, text) : null];
  return locked
    ? h('div', { class: 'line is-closed', 'aria-disabled': 'true' }, body, h('span', { class: 'line-end' }, icon('lock'), t('level.soon')))
    : h('a', { class: 'line', href }, body, h('span', { class: 'line-end' }, t('level.open'), ' ', icon('arrowRight')));
}

const ROMAN = ['I', 'II', 'III'];

export async function render({ params }) {
  const { f, n } = params;
  const { niv } = await levelInfo(f, n);
  currentTitle = label(niv.label);
  if (isLocked(niv)) return soonPage({ titleText: label(niv.label) });
  const chapters = await niveauChapters(f, niv);
  const devoirs = await loadResourcesCatalog().then((cat) => levelDevoirs(cat, f, n).length + levelDevoirs(cat, f, n, 'devoir-surveille').length).catch(() => 0);
  // A chapter with "locked": true is not offered: if every chapter is locked, the choice stays closed.
  const openChapters = chapters.filter(({ chapter }) => !isLocked(chapter)).length;
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label) }]),
    h('div', null, h('h1', null, label(niv.label)), h('p', { class: 'muted' }, t('level.chooseMode'))),
    h('ol', { class: 'lines' }, levelChoices({ f, n, niv, openChapters, devoirs }).map((c, i) => h('li', null, levelLine({
      locked: c.locked, href: c.href, num: ROMAN[i], titleText: t(c.titleKey), text: t(c.textKey) })))));
}
