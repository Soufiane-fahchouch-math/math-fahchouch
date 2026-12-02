// « Bientôt disponible » page: locked levels / semesters typed in the address bar,
// and the teacher / class space, which is CLOSED in this phase (no link to it anywhere).
// The real teacher space will need Supabase Auth with a single allowed account,
// enforced server-side by RLS, plus MFA (see SPEC.md).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button } from '../ui/components.js';

export function title() { return t('soon.title'); }

export function soonPage({ titleText } = {}) {
  return h('div', { class: 'container narrow stack-lg center soon-page' },
    h('span', { class: 'icon-tile' }, icon('lock')),
    h('h1', null, titleText || t('soon.title')),
    h('p', { class: 'muted' }, titleText ? t('soon.title') : t('soon.text')),
    button(t('soon.back'), { variant: 'primary', iconName: 'home', href: '#/' }));
}

export function render() { return soonPage(); }
