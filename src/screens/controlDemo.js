// CONTRÔLE — code screen, DEMO ONLY (#/controle/:f/:n).
// No exam system in this phase: no Supabase, no timer, no score, no login.
// The only accepted code is the public demo code below, shown on the screen.
// NEVER put a real exam code in this file or anywhere in the repo (it is public).
import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, notice, field } from '../ui/components.js';
import { breadcrumb, label } from './courses.js';
import { levelInfo, niveauHref } from './niveau.js';
import { soonPage } from './soon.js';
import { isLocked, isControleLocked } from '../lib/courses.js';
import { DEMO_CODE, isDemoCode } from '../lib/controlDemo.js';

let currentTitle = '';
export function title() { return currentTitle; }

export async function render({ params }) {
  const { f, n } = params;
  const { niv } = await levelInfo(f, n);
  currentTitle = `${t('level.examTitle')} · ${label(niv.label)}`;
  if (isLocked(niv) || isControleLocked(niv)) return soonPage({ titleText: label(niv.label) });
  const back = niveauHref(f, n);
  const out = h('div', { 'aria-live': 'polite' });
  const codeField = field({ label: t('control.codeLabel'), name: 'code', hint: t('control.codeHint', { code: DEMO_CODE }), autocomplete: 'off', attrs: { autocapitalize: 'characters', spellcheck: 'false' } });

  const form = h('form', { class: 'card stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    const ok = isDemoCode(form.elements.code.value);
    clear(out).append(ok
      ? h('div', { class: 'card card-hero stack-sm center' },
        h('span', { class: 'icon-tile accent' }, icon('unlock')),
        h('h2', null, t('control.demoTitle')),
        h('p', null, t('control.demoText')),
        button(t('control.toTraining'), { variant: 'primary', iconName: 'target', href: `${back}/entrainement` }))
      : notice(t('control.wrong'), 'danger', 'alert'));
  } },
  codeField,
  button(t('control.submit'), { variant: 'primary', type: 'submit', iconName: 'lock', block: true }));

  return h('div', { class: 'container narrow stack-lg' },
    breadcrumb([{ label: t('common.home'), href: '#/' }, { label: label(niv.label), href: back }, { label: t('level.examTitle') }]),
    h('h1', null, icon('lock'), ' ', t('level.examTitle')),
    notice(t('control.demoNotice'), 'warning', 'info'),
    form,
    out);
}
