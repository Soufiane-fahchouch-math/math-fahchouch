// Home: clear entries — courses, public practice and class space (SPEC 6c).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button } from '../ui/components.js';
import { courseProgressCard } from '../courses/homeProgress.js';

export function title() { return ''; }

export async function render({ api }) {
  const session = await api.getStudentSession();
  const classHref = session ? '#/student' : '#/class';
  const progressCard = await courseProgressCard();

  const entry = (opts) => h('a', { class: ['card card-lg card-link entry', opts.hero && 'card-hero hero-card'], href: opts.href },
    h('span', { class: ['icon-tile', opts.accent && 'accent'] }, icon(opts.icon)),
    h('h2', null, opts.title),
    h('p', null, opts.text),
    h('span', { class: ['btn', opts.hero ? 'btn-primary' : 'btn-outline'] }, opts.cta, icon('arrowRight')));

  return h('div', { class: 'container' },
    h('section', { class: 'hero' },
      h('h1', null, h('span', { class: 'grad' }, t('home.title'))),
      h('p', null, t('home.subtitle'))),
    progressCard ? h('div', { class: 'home-progress-wrap' }, progressCard) : null,
    h('div', { class: 'grid-3 home-entries' },
      entry({ href: '#/courses', icon: 'school', title: t('courses.homeTitle'), text: t('courses.homeText'), cta: t('courses.homeCta') }),
      entry({ href: '#/practice', icon: 'book', accent: true, title: t('home.freeTitle'), text: t('home.freeText'), cta: t('home.freeCta') }),
      entry({ href: classHref, icon: 'users', hero: true, title: t('home.classTitle'), text: t('home.classText'), cta: session ? t('student.hello', { name: session.student.name.split(' ')[0] }) : t('home.classCta') })),
    h('div', { class: 'features' },
      h('span', null, icon('check'), t('home.f1')),
      h('span', null, icon('check'), t('home.f2')),
      h('span', null, icon('check'), t('home.f3'))),
    h('p', { class: 'center' }, button(t('home.teacherLink'), { variant: 'ghost', size: 'sm', iconName: 'user', href: '#/teacher' })));
}
