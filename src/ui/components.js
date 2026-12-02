// Reusable UI components. Each returns a DOM element.
// All visible texts come from i18n (t) or from the caller.
import { h, nextId, clear } from './dom.js';
import { icon } from './icons.js';
import { t, formatNumber } from '../i18n/i18n.js';
import { mathEl, sanitizeSvg } from './math.js';
import { getPref, setPref } from './prefs.js';
import { SETTINGS } from '../config/settings.js';

// ── Button ───────────────────────────────────────────────────
export function button(label, { variant = '', size = '', iconName, iconEnd, block, onClick, type = 'button', attrs = {}, href } = {}) {
  const cls = ['btn', variant && `btn-${variant}`, size && `btn-${size}`, block && 'btn-block', !label && 'btn-icon', attrs.class];
  const content = [iconName && icon(iconName), label && h('span', null, label), iconEnd && icon(iconEnd)];
  const tag = href ? 'a' : 'button';
  const el = h(tag, { ...attrs, class: cls, type: href ? undefined : type, href, onClick }, content);
  return el;
}

export function iconButton(iconName, label, opts = {}) {
  return button('', { ...opts, iconName, attrs: { ...(opts.attrs || {}), 'aria-label': label, title: label } });
}

// ── Card ─────────────────────────────────────────────────────
export function card(children, { className = '', title, titleIcon, tag = 'section', attrs = {} } = {}) {
  return h(tag, { ...attrs, class: ['card', className] },
    title && h('h2', { class: 'card-title' }, titleIcon && icon(titleIcon), title),
    children);
}

// ── Badge ────────────────────────────────────────────────────
export function badge(text, variant = '', iconName) {
  return h('span', { class: ['badge', variant && `badge-${variant}`] }, iconName && icon(iconName), text);
}

// ── Input field with label, hint and error ───────────────────
export function field({ label, type = 'text', name, value = '', hint, error, required, autocomplete, inputmode, placeholder, multiline, options, attrs = {} }) {
  const id = nextId('f');
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = `${id}-err`;
  let control;
  if (options) {
    control = h('select', { id, name, class: 'select', required, ...attrs },
      options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label)));
  } else if (multiline) {
    control = h('textarea', { id, name, class: 'textarea', required, placeholder, ...attrs }, value);
  } else {
    control = h('input', { id, name, type, value, class: 'input', required, autocomplete, inputmode, placeholder, ...attrs });
  }
  if (hintId) control.setAttribute('aria-describedby', hintId);
  const errorEl = h('p', { id: errId, class: 'error', role: 'alert', hidden: !error }, error || '');
  const wrap = h('div', { class: 'field' },
    h('label', { for: id }, label, required && h('span', { 'aria-hidden': 'true' }, ' *')),
    control,
    hint && h('p', { id: hintId, class: 'hint' }, hint),
    errorEl);
  wrap.control = control;
  wrap.setError = (msg) => {
    errorEl.textContent = msg || '';
    errorEl.hidden = !msg;
    control.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) control.setAttribute('aria-errormessage', errId);
  };
  return wrap;
}

// ── Progress bar ─────────────────────────────────────────────
export function progressBar({ value = 0, max = 1, label } = {}) {
  const fill = h('div', { class: 'progress-fill' });
  const text = h('span');
  const track = h('div', { class: 'progress-track', role: 'progressbar', 'aria-valuemin': '0' }, fill);
  const el = h('div', { class: 'progress' }, h('div', { class: 'progress-label' }, h('span', null, label || ''), text), track);
  el.update = (v, m = max) => {
    const pct = m > 0 ? Math.round((v / m) * 100) : 0;
    fill.style.setProperty('--value', `${pct}%`);
    track.setAttribute('aria-valuemax', String(m));
    track.setAttribute('aria-valuenow', String(v));
    track.setAttribute('aria-valuetext', `${v} / ${m}`);
    if (label) track.setAttribute('aria-label', label);
    text.textContent = `${v} / ${m}`;
  };
  el.update(value, max);
  return el;
}

// ── Timer chip ───────────────────────────────────────────────
/** Shows remaining time. level: 'normal' | 'warning' | 'danger'. */
export function timerChip() {
  const time = h('span', { class: 'timer-text' }, '--:--');
  const el = h('div', { class: 'timer', role: 'timer', 'aria-live': 'off' }, icon('clock'), time);
  el.update = (text, level = 'normal', srLabel) => {
    time.textContent = text;
    el.classList.toggle('warning', level === 'warning');
    el.classList.toggle('danger', level === 'danger');
    el.setAttribute('aria-label', srLabel || text);
  };
  return el;
}

// ── Question-number grid cell ────────────────────────────────
/** state: 'answered' | 'idk' | 'unanswered'. */
export function qGridCell(number, { state = 'unanswered', current = false, onClick } = {}) {
  const stateLabel = t(`exam.grid.${state}`);
  return h('button', {
    type: 'button',
    class: ['qcell', state !== 'unanswered' && state, current && 'current'],
    'aria-label': t('exam.grid.cellLabel', { n: number, state: stateLabel }),
    'aria-current': current ? 'true' : undefined,
    onClick,
  }, String(number));
}

export function gridLegend() {
  return h('div', { class: 'legend', 'aria-hidden': 'true' },
    h('span', null, h('i', { style: { background: 'var(--success)' } }), t('exam.grid.answered')),
    h('span', null, h('i', { style: { background: 'var(--surface-3)', border: '1px solid var(--border-strong)' } }), t('exam.grid.idk')),
    h('span', null, h('i', { style: { background: 'var(--warning-soft)', border: '2px dashed var(--warning)' } }), t('exam.grid.unanswered')));
}

// ── Inline notice ────────────────────────────────────────────
export function notice(content, variant = 'info', iconName) {
  const ic = iconName || { info: 'info', success: 'check', warning: 'alert', danger: 'alert' }[variant];
  return h('div', { class: ['notice', variant], role: variant === 'danger' ? 'alert' : undefined }, icon(ic), h('div', null, content));
}

// ── Toast ────────────────────────────────────────────────────
let toastRegion;
export function toast(message, variant = '', ms = 3200) {
  if (!toastRegion) {
    toastRegion = h('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastRegion);
  }
  const el = h('div', { class: ['toast', variant] },
    variant && icon(variant === 'success' ? 'check' : 'alert'), h('span', null, message));
  toastRegion.append(el);
  setTimeout(() => el.remove(), ms);
  return el;
}

// ── Modal (native <dialog>: focus trap + Esc for free) ──────
export function modal({ title, body, actions = [], wide = false, dismissible = true, onClose } = {}) {
  const titleId = nextId('m');
  const dlg = h('dialog', { class: ['modal', wide && 'wide'], 'aria-labelledby': titleId });
  const close = (value) => { if (dlg.open) dlg.close(value ?? ''); };
  dlg.append(...[
    h('div', { class: 'modal-head' },
      h('h2', { id: titleId }, title),
      dismissible && iconButton('x', t('common.close'), { variant: 'ghost', onClick: () => close('') })),
    h('div', { class: 'modal-body' }, body),
    actions.length ? h('div', { class: 'modal-foot' }, actions) : null,
  ].filter(Boolean));
  dlg.addEventListener('cancel', (e) => { if (!dismissible) e.preventDefault(); });
  dlg.addEventListener('close', () => { onClose?.(dlg.returnValue); dlg.remove(); });
  if (dismissible) dlg.addEventListener('click', (e) => { if (e.target === dlg) close(''); });
  return {
    el: dlg,
    open() { document.body.append(dlg); dlg.showModal(); return this; },
    close,
  };
}

/** Promise<boolean> confirmation dialog. */
export function confirmDialog({ title, message, confirmLabel = t('common.confirm'), cancelLabel = t('common.cancel'), danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const m = modal({
      title,
      body: typeof message === 'string' ? h('p', null, message) : message,
      onClose: () => resolve(result),
      actions: [
        button(cancelLabel, { variant: 'outline', onClick: () => m.close() }),
        button(confirmLabel, { variant: danger ? 'danger' : 'primary', onClick: () => { result = true; m.close(); } }),
      ],
    });
    m.open();
  });
}

// ── Tabs (keyboard: ← → Home End) ───────────────────────────
export function tabs(items, { initial = items[0]?.id, onChange, label } = {}) {
  const list = h('div', { class: 'tablist', role: 'tablist', 'aria-label': label });
  const panel = h('div', { role: 'tabpanel', tabindex: '0' });
  const buttons = new Map();
  let active = null;

  async function select(id, focus = false) {
    const item = items.find((i) => i.id === id) || items[0];
    active = item.id;
    for (const [bid, b] of buttons) {
      const on = bid === active;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    }
    panel.setAttribute('aria-labelledby', buttons.get(active).id);
    clear(panel);
    const content = await item.render();
    if (active === item.id) panel.append(content);
    onChange?.(active);
  }

  items.forEach((item) => {
    const b = h('button', { type: 'button', class: 'tab', role: 'tab', id: nextId('tab'), onClick: () => select(item.id) },
      item.icon && icon(item.icon), ' ', item.label);
    b.addEventListener('keydown', (e) => {
      const idx = items.findIndex((i) => i.id === item.id);
      const rtl = document.documentElement.dir === 'rtl';
      let next = null;
      if (e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) next = items[(idx + 1) % items.length];
      if (e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) next = items[(idx - 1 + items.length) % items.length];
      if (e.key === 'Home') next = items[0];
      if (e.key === 'End') next = items[items.length - 1];
      if (next) { e.preventDefault(); select(next.id, true); }
    });
    buttons.set(item.id, b);
    list.append(b);
  });
  const el = h('div', { class: 'tabs' }, list, panel);
  el.select = select;
  select(initial);
  return el;
}

// ── Figure with tap-to-zoom ──────────────────────────────────
export function figure(svgString, altText = '') {
  const svg = sanitizeSvg(svgString);
  if (!svg) return null;
  if (altText) svg.setAttribute('aria-label', altText);
  const btn = h('button', { type: 'button', class: 'figure', 'aria-label': t('figure.zoomOpen') },
    svg, h('span', { class: 'zoom-hint', 'aria-hidden': 'true' }, icon('zoom'), t('figure.tapToZoom')));
  btn.addEventListener('click', () => openZoom(svgString, altText));
  return btn;
}

function openZoom(svgString, altText) {
  let zoom = 1.5;
  const svg = sanitizeSvg(svgString);
  if (altText) svg.setAttribute('aria-label', altText);
  const stage = h('div', { class: 'zoom-stage' }, svg);
  const apply = () => stage.style.setProperty('--zoom', String(zoom));
  apply();
  const m = modal({
    title: t('figure.title'),
    wide: true,
    body: h('div', { class: 'stack' }, stage,
      h('div', { class: 'row center', style: { 'justify-content': 'center' } },
        iconButton('minus', t('figure.zoomOut'), { variant: 'outline', onClick: () => { zoom = Math.max(1, zoom - 0.5); apply(); } }),
        iconButton('plus', t('figure.zoomIn'), { variant: 'outline', onClick: () => { zoom = Math.min(4, zoom + 0.5); apply(); } }))),
  });
  m.open();
}

// ── Font size +/- (exam & practice reading) ──────────────────
export function fontSizeControl() {
  const { min, max, step } = SETTINGS.ui.fontScale;
  const apply = (v) => document.documentElement.style.setProperty('--content-scale', String(v));
  let scale = getPref('fontScale', 1);
  apply(scale);
  const change = (d) => {
    scale = Math.min(max, Math.max(min, Math.round((scale + d) * 100) / 100));
    setPref('fontScale', scale);
    apply(scale);
  };
  return h('div', { class: 'font-ctrl', role: 'group', 'aria-label': t('font.label') },
    h('button', { type: 'button', 'aria-label': t('font.smaller'), title: t('font.smaller'), onClick: () => change(-step) }, 'A−'),
    h('button', { type: 'button', 'aria-label': t('font.bigger'), title: t('font.bigger'), onClick: () => change(step) }, 'A+'));
}

// ── "Rappel de cours" card ───────────────────────────────────
export function rappelCard(skill) {
  if (!skill?.rappel) return null;
  return h('aside', { class: 'rappel', 'aria-label': t('practice.rappel') },
    h('div', { class: 'card-title' }, icon('bulb'), t('practice.rappel'), ' — ', skill.label),
    mathEl('div', skill.rappel));
}

// ── Misconception note ("Tu as probablement…") ───────────────
export function misconceptionNote(text, label = t('practice.probably')) {
  if (!text) return null;
  return h('div', { class: 'misconception', role: 'note' },
    h('strong', null, label), ' ', mathEl('span', text));
}

// ── Score ring /20 ───────────────────────────────────────────
export function scoreRing(score, outOf = 20) {
  const pct = Math.max(0, Math.min(100, (score / outOf) * 100));
  return h('div', { class: 'score-ring', style: { '--pct': String(pct) }, role: 'img', 'aria-label': t('result.scoreAria', { score: formatNumber(score), outOf }) },
    h('div', { class: 'score-value' },
      h('div', { class: 'score-big' }, formatNumber(score)),
      h('div', { class: 'score-of' }, `/ ${outOf}`)));
}

export function statRow(items) {
  return h('div', { class: 'stat-row' }, items.map((s) => h('div', { class: ['stat', s.variant] }, h('b', null, String(s.value)), h('span', null, s.label))));
}

// ── Simple line chart (progress /20) ─────────────────────────
export function lineChart(points, { max = 20, height = 180, ariaLabel } = {}) {
  const W = 420; const H = height; const P = { l: 30, r: 16, t: 22, b: 30 };
  const ns = (tag, attrs = {}) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); return el; };
  const svg = ns('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': ariaLabel || '' });
  const defs = ns('defs');
  const grad = ns('linearGradient', { id: 'chartGrad', x1: '0', x2: '0', y1: '0', y2: '1' });
  grad.append(ns('stop', { offset: '0%', 'stop-color': 'var(--primary)' }), ns('stop', { offset: '100%', 'stop-color': 'var(--primary)', 'stop-opacity': '0' }));
  defs.append(grad); svg.append(defs);
  const x = (i) => P.l + (points.length <= 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (points.length - 1));
  const y = (v) => P.t + (1 - v / max) * (H - P.t - P.b);
  [0, 10, 20].forEach((v) => {
    svg.append(ns('line', { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: 'grid-line' }));
    const lbl = ns('text', { x: P.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'axis-label' }); lbl.textContent = String(v); svg.append(lbl);
  });
  if (points.length) {
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
    svg.append(ns('path', { d: `${d} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`, class: 'area' }));
    svg.append(ns('path', { d, class: 'line' }));
    points.forEach((p, i) => {
      svg.append(ns('circle', { cx: x(i), cy: y(p.value), r: 6, class: 'point' }));
      const v = ns('text', { x: x(i), y: y(p.value) - 12, 'text-anchor': 'middle', class: 'value-label' }); v.textContent = formatNumber(p.value); svg.append(v);
      const l = ns('text', { x: x(i), y: H - 10, 'text-anchor': 'middle', class: 'axis-label' }); l.textContent = p.label; svg.append(l);
    });
  }
  return svg;
}

export function spinner() { return h('div', { class: 'spinner', role: 'status', 'aria-label': t('common.loading') }); }

export function emptyState(text, iconName = 'sparkles') {
  return h('div', { class: 'empty' }, icon(iconName, { className: 'big' }), h('p', null, text));
}
