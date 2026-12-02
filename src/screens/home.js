// Home: hero with the teacher's card (name + email, from settings.js),
// course progress, the main entries (Cours, Ressources, Entraînement libre,
// Espace classe) and the latest resources.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button } from '../ui/components.js';
import { courseProgressCard } from '../courses/homeProgress.js';
import { loadResources, resourceCard } from './resources.js';
import { sortResources } from '../lib/resources.js';
import { SETTINGS } from '../config/settings.js';

export function title() { return ''; }

const SYMBOLS = ['∑', 'π', '∫', '√', 'Δ', '∞', 'f′', 'ℝ', 'lim', 'θ', 'eˣ', '≤'];

/** Small, eye-catching author card: animated gradient ring, name, email. */
function authorCard() {
  const { name, email } = SETTINGS.site.author;
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return h('aside', { class: 'author-card', 'aria-label': t('home.authorLabel') },
    h('span', { class: 'author-avatar', 'aria-hidden': 'true' }, h('span', null, initials)),
    h('span', { class: 'author-text' },
      h('span', { class: 'author-role' }, t('home.authorRole')),
      h('strong', { class: 'author-name' }, name),
      h('a', { class: 'author-mail', href: `mailto:${email}` }, icon('mail'), email)));
}

function mathBackdrop() {
  return h('div', { class: 'math-backdrop', 'aria-hidden': 'true' },
    SYMBOLS.map((s, i) => h('span', { style: { '--i': String(i), left: `${(i * 8 + 3) % 94}%`, top: `${((i * 37) % 78) + 6}%` } }, s)));
}

export async function render({ api }) {
  const session = await api.getStudentSession();
  const classHref = session ? '#/student' : '#/class';
  const [progressCard, resources] = await Promise.all([
    courseProgressCard(),
    loadResources().catch(() => []),
  ]);
  const latest = sortResources(resources).slice(0, 3);

  const entry = (opts) => h('a', { class: ['card card-lg card-link entry', opts.hero && 'card-hero hero-card'], href: opts.href },
    h('span', { class: ['icon-tile', opts.accent && 'accent'] }, icon(opts.icon)),
    h('h2', null, opts.title),
    h('p', null, opts.text),
    h('span', { class: ['btn', opts.hero ? 'btn-primary' : 'btn-outline'] }, opts.cta, icon('arrowRight')));

  return h('div', { class: 'container wide home' },
    h('section', { class: 'hero home-hero' },
      mathBackdrop(),
      authorCard(),
      h('h1', null, h('span', { class: 'grad' }, t('home.title'))),
      h('p', null, t('home.subtitle')),
      h('div', { class: 'hero-actions' },
        button(t('courses.homeCta'), { variant: 'primary', size: 'lg', iconName: 'book', href: '#/courses' }),
        button(t('resources.title'), { variant: 'outline', size: 'lg', iconName: 'file', href: '#/ressources' }))),
    progressCard ? h('div', { class: 'home-progress-wrap' }, progressCard) : null,
    h('div', { class: 'grid-2 home-entries' },
      entry({ href: '#/courses', icon: 'school', title: t('courses.homeTitle'), text: t('courses.homeText'), cta: t('courses.homeCta') }),
      entry({ href: '#/ressources', icon: 'file', accent: true, title: t('resources.title'), text: t('resources.homeText'), cta: t('resources.homeCta') }),
      entry({ href: '#/practice', icon: 'target', accent: true, title: t('home.freeTitle'), text: t('home.freeText'), cta: t('home.freeCta') }),
      entry({ href: classHref, icon: 'users', hero: true, title: t('home.classTitle'), text: t('home.classText'), cta: session ? t('student.hello', { name: session.student.name.split(' ')[0] }) : t('home.classCta') })),
    latest.length ? h('section', { class: 'stack home-latest' },
      h('div', { class: 'row between' },
        h('h2', null, icon('sparkles'), ' ', t('home.latest')),
        button(t('home.seeAll'), { variant: 'ghost', size: 'sm', iconEnd: 'arrowRight', href: '#/ressources' })),
      h('div', { class: 'stack' }, latest.map((it) => resourceCard(it)))) : null,
    h('div', { class: 'features' },
      h('span', null, icon('check'), t('home.f1')),
      h('span', null, icon('check'), t('home.f2')),
      h('span', null, icon('check'), t('home.f3'))),
    h('p', { class: 'center' }, button(t('home.teacherLink'), { variant: 'ghost', size: 'sm', iconName: 'user', href: '#/teacher' })));
}
