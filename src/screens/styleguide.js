// STYLE GUIDE (/styleguide): every component, light and dark side by side.
// Each panel forces its theme with data-theme, so both show whatever the system setting.
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/i18n.js';
import { button, iconButton, card, badge, field, progressBar, timerChip, qGridCell, gridLegend, notice, toast, modal, tabs, figure, fontSizeControl, rappelCard, misconceptionNote, scoreRing, statRow } from '../ui/components.js';
import { questionView } from '../ui/question.js';
import { mathEl } from '../ui/math.js';

export function title() { return t('styleguide.title'); }

const SAMPLE_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 120'><title>Exemple</title><line x1='10' y1='100' x2='190' y2='100' stroke='#151933'/><line x1='30' y1='110' x2='30' y2='10' stroke='#151933'/><path d='M30,100 Q110,-40 190,100' fill='none' stroke='#4338ca' stroke-width='3'/></svg>";

function section(name, ...content) {
  return h('section', { class: 'sg-section' }, h('h3', null, name), ...content);
}

function panel(theme) {
  const swatch = (v) => h('div', { class: 'swatch' }, h('i', { style: { background: `var(${v})` } }), h('span', null, v.replace('--', '')));
  const timers = ['normal', 'warning', 'danger'].map((lvl, i) => { const c = timerChip(); c.update(['24:12', '04:30', '00:42'][i], lvl); return c; });
  const err = field({ label: t('login.email'), type: 'email', value: 'pas-un-email' });
  err.setError(t('errors.email_invalid'));

  return h('div', { class: 'sg-panel', 'data-theme': theme },
    h('h2', null, icon(theme === 'dark' ? 'moon' : 'sun'), t(`styleguide.${theme}`)),
    section(t('styleguide.colors'), h('div', { class: 'swatches' },
      ['--primary', '--accent', '--success', '--danger', '--warning', '--info', '--surface', '--surface-2', '--text', '--text-muted'].map(swatch))),
    section(t('styleguide.buttons'), h('div', { class: 'row' },
      button('Primaire', { variant: 'primary', iconName: 'play' }), button('Accent', { variant: 'accent' }),
      button('Contour', { variant: 'outline' }), button('Discret', { variant: 'ghost' }), button('Danger', { variant: 'danger' }),
      button('Désactivé', { variant: 'primary', attrs: { disabled: true } }), iconButton('plus', 'Ajouter', { variant: 'outline' }),
      button('Grand', { variant: 'primary', size: 'lg' }), button('Petit', { size: 'sm' }))),
    section(t('styleguide.cards'), h('div', { class: 'grid-2' },
      card([h('p', null, 'Carte standard.')], { title: 'Titre', titleIcon: 'book' }),
      h('div', { class: 'card card-hero' }, h('b', null, 'Carte héro'), h('p', null, 'Bloc d\'encre, texte couleur papier.')))),
    section(t('styleguide.inputs'), h('div', { class: 'stack' },
      field({ label: t('login.classCode'), hint: t('login.classCodeHint') }), err,
      field({ label: t('public.difficulty'), options: [{ value: 'e', label: t('difficulty.easy') }, { value: 'm', label: t('difficulty.medium') }] }))),
    section(t('styleguide.badges'), h('div', { class: 'row' },
      badge('Neutre'), badge('Primaire', 'primary'), badge('Accent', 'accent'), badge('Juste', 'success', 'check'),
      badge('Fausse', 'danger', 'x'), badge('Attention', 'warning'), badge('Info', 'info'), badge(t('practice.mastered'), 'mastered', 'trophy'))),
    section(t('styleguide.progress'), progressBar({ label: t('exam.progress'), value: 5, max: 8 })),
    section(t('styleguide.timer'), h('div', { class: 'row' }, timers, fontSizeControl())),
    section(t('styleguide.grid'), h('div', { class: 'stack-sm' },
      h('div', { class: 'qgrid', style: { 'max-inline-size': '320px' } },
        qGridCell(1, { state: 'answered' }), qGridCell(2, { state: 'answered', current: true }), qGridCell(3, { state: 'idk' }),
        qGridCell(4), qGridCell(5), qGridCell(6, { state: 'answered' })),
      gridLegend())),
    section(t('styleguide.notices'), h('div', { class: 'stack-sm' },
      notice('Information', 'info'), notice('Réussi', 'success'), notice('Attention', 'warning'), notice('Erreur', 'danger'),
      misconceptionNote('confondu dérivée et fonction.'),
      rappelCard({ label: 'Dérivation', rappel: '$$\\boxed{(x^n)\'=nx^{n-1}}$$' }),
      h('div', { class: 'locked' }, icon('lock'), 'Verrouillé'))),
    section(t('styleguide.modal'), h('div', { class: 'row' },
      button(t('styleguide.openModal'), { variant: 'outline', onClick: () => modal({ title: t('styleguide.modal'), body: h('p', null, t('styleguide.sampleText')), actions: [button(t('common.close'), { variant: 'primary', onClick: (e) => e.target.closest('dialog').close() })] }).open() }),
      button(t('styleguide.showToast'), { variant: 'outline', onClick: () => toast(t('styleguide.toastText'), 'success') }))),
    section(t('styleguide.tabs'), tabs([
      { id: 'a', label: t('styleguide.tabA'), render: () => h('p', null, 'A') },
      { id: 'b', label: t('styleguide.tabB'), render: () => h('p', null, 'B') },
      { id: 'c', label: t('styleguide.tabC'), render: () => h('p', null, 'C') },
    ])),
    section(t('styleguide.math'), h('div', { class: 'stack-sm' },
      mathEl('p', 'Inline : $f(x)=\\dfrac{2x+1}{x-1}$ et $\\lim_{x\\to+\\infty} f(x)=2$.'),
      h('p', null, t('styleguide.longFormula')),
      mathEl('div', '$$S=\\sum_{k=0}^{n} q^k = 1+q+q^2+q^3+q^4+q^5+q^6+q^7+q^8+q^9+q^{10}+\\dots+q^{n}=\\dfrac{q^{n+1}-1}{q-1}\\quad (q\\neq 1)$$'))),
    section(t('styleguide.options'), questionView({ q: { id: `sg-${theme}`, text: 'Que vaut $(x^3)\'$ ?', points: 2.5, options: [{ id: 'a', text: '$3x^2$' }, { id: 'b', text: '$x^2$' }, { id: 'c', text: '$3x^3$' }] }, number: 1, showIdk: true, selected: 'a' })),
    section(t('styleguide.figure'), figure(SAMPLE_SVG, 'Parabole')),
    section('Score', h('div', { class: 'stack' }, scoreRing(14.5), statRow([{ value: 6, label: t('result.correct'), variant: 'success' }, { value: 1, label: t('result.wrong'), variant: 'danger' }, { value: 1, label: t('result.skipped'), variant: 'warning' }]))));
}

export async function render() {
  return h('div', { class: 'container wide stack-lg' },
    h('div', null, h('h1', null, t('styleguide.title')), h('p', { class: 'muted' }, t('styleguide.intro'))),
    h('div', { class: 'sg-panels' }, panel('light'), panel('dark')));
}
