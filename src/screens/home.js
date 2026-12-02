// Home: compact teacher bar, level choice (→ Entraînement / Contrôle),
// « Reprendre » card, links (Ressources, Devoirs, Sujets type bac) and the
// latest resources. Name, role and e-mail come from settings.js.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button } from '../ui/components.js';
import { practiceProgressCard } from '../courses/homeProgress.js';
import { loadResources, resourceCard } from './resources.js';
import { sortResources } from '../lib/resources.js';
import { loadCatalog } from '../courses/repo.js';
import { label } from './courses.js';
import { SETTINGS } from '../config/settings.js';

export function title() { return ''; }

const SYMBOLS = ['∑', 'π', '∫', '√', 'Δ', '∞', 'f′', 'ℝ', 'lim', 'θ', 'eˣ', '≤'];

/** One-line teacher bar: name · role · mail icon (hidden if no e-mail in settings.js). */
export function teacherBar() {
  const { name, email } = SETTINGS.site.author;
  return h('aside', { class: 'teacher-bar', 'aria-label': t('home.authorLabel') },
    h('strong', null, name),
    h('span', { class: 'teacher-role', title: t('home.authorRole') }, t('home.authorRole')),
    email ? h('a', { class: 'btn btn-ghost btn-icon btn-sm', href: `mailto:${email}`, 'aria-label': t('home.mailLabel', { name }), title: t('home.mailLabel', { name }) }, icon('mail')) : null);
}

function mathBackdrop() {
  return h('div', { class: 'math-backdrop', 'aria-hidden': 'true' },
    SYMBOLS.map((s, i) => h('span', { style: { '--i': String(i), left: `${(i * 8 + 3) % 94}%`, top: `${((i * 37) % 78) + 6}%` } }, s)));
}

export async function render() {
  const [progressCard, resources, catalog] = await Promise.all([
    practiceProgressCard().catch(() => null),
    loadResources().catch(() => []),
    loadCatalog().catch(() => ({ filieres: [] })),
  ]);
  const latest = sortResources(resources).slice(0, 3);
  const levels = (catalog.filieres || []).flatMap((fil) => (fil.niveaux || []).map((niv) => ({ fil, niv })));

  return h('div', { class: 'container wide home' },
    teacherBar(),
    h('section', { class: 'hero home-hero' },
      mathBackdrop(),
      h('h1', null, h('span', { class: 'grad' }, t('home.title'))),
      h('p', null, t('home.subtitle'))),
    progressCard ? h('div', { class: 'home-progress-wrap' }, progressCard) : null,
    h('section', { class: 'stack' },
      h('h2', null, t('home.chooseLevel')),
      h('div', { class: 'grid-2 home-entries' }, levels.map(({ fil, niv }, i) => h('a', { class: ['card card-lg card-link entry', i === 0 && 'card-hero hero-card'], href: `#/niveau/${fil.id}/${niv.id}` },
        h('span', { class: ['icon-tile', i > 0 && 'accent'] }, icon('school')),
        h('h2', null, label(niv.label)),
        h('p', null, t('home.levelText')),
        h('span', { class: ['btn', i === 0 ? 'btn-primary' : 'btn-outline'] }, t('home.levelCta'), icon('arrowRight')))))),
    h('nav', { class: 'home-links row', 'aria-label': t('home.linksLabel') },
      button(t('resources.title'), { variant: 'outline', iconName: 'file', href: '#/ressources' }),
      button(t('devoirs.title'), { variant: 'outline', iconName: 'calendar', href: '#/devoirs' }),
      button(t('exams.title'), { variant: 'outline', iconName: 'book', href: '#/examens' })),
    latest.length ? h('section', { class: 'stack home-latest' },
      h('div', { class: 'row between' },
        h('h2', null, icon('sparkles'), ' ', t('home.latest')),
        button(t('home.seeAll'), { variant: 'ghost', size: 'sm', iconEnd: 'arrowRight', href: '#/ressources' })),
      h('div', { class: 'stack' }, latest.map((it) => resourceCard(it)))) : null,
    h('div', { class: 'features' },
      h('span', null, icon('check'), t('home.f1')),
      h('span', null, icon('check'), t('home.f2')),
      h('span', null, icon('check'), t('home.f3'))));
}
