// LEVEL PAGE (#/niveau/:f/:n): two cards.
//   • Entraînement — open, no code, no account (progress on this device)
//   • Contrôle 🔒   — code screen; DEMO ONLY for now (no exam system yet)
// The level and its subjects come from courses/catalog.json.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { badge } from '../ui/components.js';
import { loadCatalog, loadMatiere } from '../courses/repo.js';
import { breadcrumb, label } from './courses.js';
import { isPractice } from './training.js';

let currentTitle = '';
export function title() { return currentTitle; }

/** Level of the catalog + its matières that have at least one practice chapter. */
export async function levelInfo(f, n) {
  const cat = await loadCatalog();
  const fil = (cat.filieres || []).find((x) => x.id === f);
  const niv = fil?.niveaux?.find((x) => x.id === n);
  if (!niv) throw Object.assign(new Error('unknown level'), { code: 'not_found' });
  const mats = await Promise.all((niv.matieres || []).map(async (m) => {
    const idx = await loadMatiere(f, n, m.id).catch(() => null);
    return { matiere: m, practice: (idx?.chapters || []).filter(isPractice).length };
  }));
  return { fil, niv, mats };
}

export async function render({ params }) {
  const { f, n } = params;
  const { niv, mats } = await levelInfo(f, n);
  currentTitle = label(niv.label);
  const open = mats.filter((x) => x.practice > 0);
  const trainHref = open.length ? `#/entrainement/${f}/${n}/${open[0].matiere.id}` : null;

  const trainCard = trainHref
    ? h('a', { class: 'card card-lg card-link entry card-hero hero-card', href: trainHref },
      h('span', { class: 'icon-tile' }, icon('target')),
      h('h2', null, t('level.trainTitle')),
      h('p', null, t('level.trainText')),
      h('span', { class: 'btn btn-primary' }, t('level.trainCta'), icon('arrowRight')))
    : h('div', { class: 'card card-lg entry is-disabled', 'aria-disabled': 'true' },
      h('span', { class: 'icon-tile' }, icon('target')),
      h('h2', null, t('level.trainTitle')),
      h('p', null, t('level.soonText')),
      badge(t('level.soon'), '', 'calendar'));

  return h('div', { class: 'container stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label) }]),
    h('h1', null, label(niv.label)),
    h('div', { class: 'grid-2 home-entries' },
      trainCard,
      h('a', { class: 'card card-lg card-link entry', href: `#/controle/${f}/${n}` },
        h('span', { class: 'icon-tile accent' }, icon('lock')),
        h('h2', null, t('level.examTitle'), ' ', badge(t('level.demo'), 'warning')),
        h('p', null, t('level.examText')),
        h('span', { class: 'btn btn-outline' }, t('level.examCta'), icon('arrowRight')))));
}
