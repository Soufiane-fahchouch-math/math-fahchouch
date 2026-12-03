// Home: ONLY the compact teacher bar and the LEVELS (the footer is drawn by app.js).
// A level with "locked": true in courses/catalog.json shows a padlock and
// « Bientôt disponible » and cannot be opened. Name, role and e-mail come
// from settings.js (one value each).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { loadCatalog } from '../courses/repo.js';
import { isLocked } from '../lib/courses.js';
import { label } from './courses.js';
import { lockableCard } from './niveau.js';
import { SETTINGS } from '../config/settings.js';

export function title() { return ''; }

/** Teacher bar: name · role · ✉ + the e-mail ADDRESS in clear (hidden if no e-mail in
 *  settings.js). The address is shown as text so it can be read and copied even when the
 *  computer has no mail application set up; it wraps to its own line on a phone. */
export function teacherBar() {
  const { name, email } = SETTINGS.site.author;
  return h('aside', { class: 'teacher-bar', 'aria-label': t('home.authorLabel') },
    h('strong', null, name),
    h('span', { class: 'teacher-role', title: t('home.authorRole') }, t('home.authorRole')),
    email ? h('a', {
      class: 'btn btn-ghost btn-sm teacher-mail',
      href: `mailto:${email}`,
      // The accessible name contains the visible text (the address), as WCAG « Label in Name » asks.
      'aria-label': `${t('home.mailLabel', { name })} : ${email}`,
      title: t('home.mailLabel', { name }),
    }, icon('mail'), h('span', { class: 'teacher-mail-text' }, email)) : null);
}

export async function render() {
  const catalog = await loadCatalog().catch(() => ({ filieres: [] }));
  const levels = (catalog.filieres || []).flatMap((fil) => (fil.niveaux || []).map((niv) => ({ fil, niv })));
  return h('div', { class: 'container wide home' },
    teacherBar(),
    h('section', { class: 'stack' },
      h('h1', null, t('home.chooseLevel')),
      h('div', { class: 'grid-2 home-entries' }, levels.map(({ fil, niv }, i) => lockableCard({
        locked: isLocked(niv), href: `#/niveau/${fil.id}/${niv.id}`, iconName: 'school', titleText: label(niv.label), text: t('home.levelText'), hero: i === 0,
      })))));
}
