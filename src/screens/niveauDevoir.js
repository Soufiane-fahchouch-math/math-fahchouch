// DEVOIR of a level:
//   #/niveau/:f/:n/devoir           → two choices: Devoir maison / Devoir surveillé
//   #/niveau/:f/:n/devoir/maison    → the devoirs maison of the level (subject PDF only)
//   #/niveau/:f/:n/devoir/surveille → the devoirs surveillés of the level (subject PDF only)
// Data: resources/catalog.json, items "type": "devoir" / "devoir-surveille" (never "demo": true).
// No date is shown on the cards; corrections are not listed here.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { emptyState } from '../ui/components.js';
import { levelDevoirs } from '../lib/resources.js';
import { loadResourcesCatalog } from './resources.js';
import { breadcrumb, label } from './courses.js';
import { levelInfo, niveauHref, levelLine } from './niveau.js';
import { soonPage } from './soon.js';
import { isLocked } from '../lib/courses.js';

export const DEVOIR_KINDS = ['maison', 'surveille'];

let currentTitle = '';
export function title() { return currentTitle; }

const devoirHref = (f, n, kind) => `${niveauHref(f, n)}/devoir${kind ? `/${kind}` : ''}`;

function choiceCard(href, num, titleText, text) {
  return levelLine({ locked: false, href, num, titleText, text });
}

function devoirCard(d) {
  const href = d.file ? `resources/${d.file}` : d.url;
  return h('a', { class: 'card card-link entry', href, target: '_blank', rel: 'noopener' },
    h('span', { class: 'icon-tile' }, icon('eye')),
    h('h3', null, d.title),
    d.description ? h('p', { class: 'muted' }, d.description) : null,
    h('span', { class: 'btn btn-outline btn-sm' }, t('level.devoirCta'), icon('arrowRight')));
}

export async function render({ params }) {
  const { f, n, kind } = params;
  const { niv } = await levelInfo(f, n);
  if (isLocked(niv)) { currentTitle = label(niv.label); return soonPage({ titleText: label(niv.label) }); }
  if (kind && !DEVOIR_KINDS.includes(kind)) throw Object.assign(new Error('unknown kind'), { code: 'not_found' });
  const crumbs = [{ label: t('common.home'), href: '#/' }, { label: label(niv.label), href: niveauHref(f, n) }];

  if (!kind) {
    // Nothing to give yet: the same « Bientôt disponible » as the level page.
    const none = await loadResourcesCatalog().then((cat) => !levelDevoirs(cat, f, n).length && !levelDevoirs(cat, f, n, 'devoir-surveille').length).catch(() => true);
    if (none) { currentTitle = t('level.devoirTitle'); return soonPage({ titleText: currentTitle }); }
    currentTitle = t('level.devoirTitle');
    return h('div', { class: 'container stack-lg' },
      breadcrumb([...crumbs, { label: t('level.devoirTitle') }]),
      h('div', null, h('h1', null, t('level.devoirTitle')), h('p', { class: 'muted' }, t('level.devoirChoose'))),
      h('ol', { class: 'lines' },
        h('li', null, choiceCard(devoirHref(f, n, 'maison'), 'I', t('level.dmTitle'), t('level.dmText'))),
        h('li', null, choiceCard(devoirHref(f, n, 'surveille'), 'II', t('level.dsTitle'), t('level.dsText')))));
  }

  const isDm = kind === 'maison';
  currentTitle = isDm ? t('level.dmTitle') : t('level.dsTitle');
  const items = await loadResourcesCatalog().then((cat) => levelDevoirs(cat, f, n, isDm ? 'devoir' : 'devoir-surveille')).catch(() => []);
  return h('div', { class: 'container stack-lg' },
    breadcrumb([...crumbs, { label: t('level.devoirTitle'), href: devoirHref(f, n) }, { label: currentTitle }]),
    h('h1', null, currentTitle),
    items.length ? h('div', { class: 'stack' }, items.map(devoirCard)) : emptyState(isDm ? t('level.dmEmpty') : t('level.dsSoon'), 'calendar'));
}
