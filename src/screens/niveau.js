// LEVEL (#/niveau/:f/:n): the semesters of the level (courses/catalog.json).
//   • open semester   → #/niveau/:f/:n/:s (Entraînement / Contrôle)
//   • "locked": true  → padlock + « Bientôt disponible », not clickable
// A locked level shows the « Bientôt disponible » page (also when typed in the address bar).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { badge } from '../ui/components.js';
import { loadCatalog } from '../courses/repo.js';
import { isLocked, semestresOf } from '../lib/courses.js';
import { breadcrumb, label } from './courses.js';
import { soonPage } from './soon.js';

let currentTitle = '';
export function title() { return currentTitle; }

/** Level + semester from the catalog (throws not_found if unknown). */
export async function levelInfo(f, n, s) {
  const cat = await loadCatalog();
  const fil = (cat.filieres || []).find((x) => x.id === f);
  const niv = fil?.niveaux?.find((x) => x.id === n);
  if (!niv) throw Object.assign(new Error('unknown level'), { code: 'not_found' });
  const sem = s ? semestresOf(niv).find((x) => x.id === s) : null;
  if (s && !sem) throw Object.assign(new Error('unknown semester'), { code: 'not_found' });
  return { fil, niv, sem };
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
  const sems = semestresOf(niv);
  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label) }]),
    h('div', null, h('h1', null, label(niv.label)), h('p', { class: 'muted' }, t('level.chooseSemester'))),
    h('div', { class: 'grid-2 home-entries' }, sems.map((s, i) => lockableCard({
      locked: isLocked(s), href: `#/niveau/${f}/${n}/${s.id}`, iconName: 'calendar', titleText: label(s.label), hero: i === 0,
    }))));
}
