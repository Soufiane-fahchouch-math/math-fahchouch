// RESOURCES (#/ressources): PDF documents and devoirs maison from
// resources/catalog.json. Devoirs show their due date; the correction button
// unlocks on correction.availableFrom. Guide: docs/GUIDE_RESSOURCES.md
// "locked": true in resources/catalog.json → the page is closed: every link shows a
// padlock + « Bientôt disponible » (not clickable) and #/ressources shows « Bientôt disponible ».
// Items marked "demo": true are NEVER shown to students.
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, formatDateTime } from '../i18n/i18n.js';
import { badge, emptyState, notice } from '../ui/components.js';
import { validateResources, visibleResources, isResourcesLocked, sortResources, filterResources, devoirStatus, isNew, startOfDay, endOfDay } from '../lib/resources.js';
import { getPref, setPref } from '../ui/prefs.js';
import { soonPage } from './soon.js';

export function title() { return t('resources.title'); }

export async function loadResourcesCatalog() {
  const url = 'resources/catalog.json';
  let res;
  try { res = await fetch(url); } catch { res = await caches?.match?.(new URL(url, location.href).href); }
  if (!res || !res.ok) throw Object.assign(new Error('resources missing'), { code: res ? 'not_found' : 'network' });
  const cat = await res.json();
  if (validateResources(cat).length) console.warn('resources/catalog.json has errors', validateResources(cat));
  return cat;
}

export async function loadResources() {
  return visibleResources(await loadResourcesCatalog());
}

/** True when the Ressources page is closed ("locked": true), or when the catalogue cannot be read. */
export async function resourcesLocked() {
  try { return isResourcesLocked(await loadResourcesCatalog()); } catch { return true; }
}

/** Link to Ressources, or — when locked — a padlock + « Bientôt disponible » that does nothing. */
export function resourcesLink(locked, { text = t('resources.title'), className = '', iconName = null } = {}) {
  if (locked) {
    return h('span', { class: ['is-locked-link', className], 'aria-disabled': 'true', title: t('level.soon') },
      icon('lock'), ' ', text, ' · ', h('small', null, t('level.soon')));
  }
  return h('a', { class: className || null, href: '#/ressources' }, iconName ? icon(iconName) : null, iconName ? ' ' : null, text);
}

const TYPE_ICON = { pdf: 'file', devoir: 'pencil', lien: 'globe' };
const hrefOf = (target) => (target.file ? `resources/${target.file}` : target.url);
const dateOnly = (d, end = false) => formatDateTime(end ? endOfDay(d) : startOfDay(d), { dateStyle: 'long' });

function openButtons(target, { primaryLabel = t('resources.open'), variant = 'primary' } = {}) {
  const href = hrefOf(target);
  return [
    h('a', { class: `btn btn-${variant} btn-sm`, href, target: '_blank', rel: 'noopener' }, icon(target.file ? 'eye' : 'globe'), primaryLabel),
    target.file ? h('a', { class: 'btn btn-ghost btn-sm', href, download: '' }, icon('download'), t('resources.download')) : null,
  ];
}

export function resourceCard(it, now = Date.now()) {
  const st = it.type === 'devoir' ? devoirStatus(it, now) : null;
  return h('article', { class: ['card resource-card', `type-${it.type}`, st?.open && 'is-open'] },
    h('div', { class: 'resource-icon', 'aria-hidden': 'true' }, icon(TYPE_ICON[it.type] || 'file')),
    h('div', { class: 'resource-body stack-sm' },
      h('div', { class: 'row' },
        badge(t(`resources.type.${it.type}`), it.type === 'devoir' ? 'warning' : it.type === 'pdf' ? 'primary' : 'accent'),
        badge(it.niveau.toUpperCase()),
        isNew(it, now) ? badge(t('resources.new'), 'success', 'sparkles') : null),
      h('h3', null, it.title),
      it.description ? h('p', { class: 'muted' }, it.description) : null,
      st ? h('p', { class: ['due', st.open ? 'due-open' : 'due-closed'] }, icon('calendar'), ' ',
        st.open ? t('resources.dueOn', { date: dateOnly(it.dueDate, true), days: st.daysLeft }) : t('resources.dueClosed', { date: dateOnly(it.dueDate, true) })) : null,
      h('div', { class: 'row' },
        ...openButtons(it, { primaryLabel: it.type === 'devoir' ? t('resources.openSubject') : it.type === 'lien' ? t('resources.openLink') : t('resources.open') }),
        it.correction && st ? (st.correctionOpen
          ? openButtons(it.correction, { primaryLabel: t('resources.correction'), variant: 'accent' })
          : h('span', { class: 'btn btn-outline btn-sm', 'aria-disabled': 'true' }, icon('lock'), t('resources.correctionFrom', { date: dateOnly(it.correction.availableFrom) }))) : null),
      h('small', { class: 'muted' }, t('resources.added', { date: dateOnly(it.date) }))));
}

export async function render() {
  const cat = await loadResourcesCatalog().catch(() => ({ locked: true }));
  if (isResourcesLocked(cat)) return soonPage({ titleText: t('resources.title') });
  const items = visibleResources(cat);
  const niveaux = [...new Set(items.map((i) => i.niveau))].sort();
  const state = getPref('resourceFilters', { niveau: '', type: '' });
  const list = h('div', { class: 'stack', 'aria-live': 'polite' });
  const bar = h('div', { class: 'stack-sm' });

  const chips = (key, values, labelOf) => h('div', { class: 'chip-row', role: 'group' },
    ['', ...values].map((v) => h('button', {
      type: 'button', class: 'toc-chip', 'aria-pressed': String(state[key] === v),
      onClick: () => { state[key] = v; setPref('resourceFilters', state); draw(); },
    }, v ? labelOf(v) : t('public.all'))));

  function draw() {
    clear(bar).append(
      chips('niveau', niveaux, (v) => v.toUpperCase()),
      chips('type', ['devoir', 'devoir-surveille', 'pdf', 'lien'].filter((ty) => items.some((i) => i.type === ty)), (v) => t(`resources.typePlural.${v}`)));
    const shown = sortResources(filterResources(items, state));
    clear(list).append(...(shown.length ? shown.map((it) => resourceCard(it)) : [emptyState(t('resources.empty'), 'file')]));
  }
  draw();

  return h('div', { class: 'container stack-lg' },
    h('div', null, h('h1', null, t('resources.title')), h('p', { class: 'muted' }, t('resources.intro'))),
    notice(t('resources.noKey'), 'info', 'info'),
    bar,
    list,
    !navigator.onLine ? notice(t('resources.offline'), 'info', 'wifiOff') : null);
}
