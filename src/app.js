// App start-up: language, theme, header, DEMO banner, router, service worker.
import { initLang, t, setLang, getLang, availableLanguages, onLangChange } from './i18n/i18n.js';
import { applyTheme, cycleTheme, getPref } from './ui/prefs.js';
import { h, clear } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { confirmDialog, toast } from './ui/components.js';
import { getApi, isDemo, unavailableApi } from './api/index.js';
import { startRouter } from './router.js';
import { SETTINGS } from './config/settings.js';
import { mailProps } from './lib/mail.js';
import { resourcesLocked, resourcesLink } from './screens/resources.js';

initLang();
applyTheme();
document.title = SETTINGS.site.name;
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());

const header = document.getElementById('app-header');
const demoSlot = document.getElementById('demo-slot');
const outlet = document.getElementById('main');
const footer = document.getElementById('app-footer');

/** Footer: teacher name · Ressources · « Signaler une erreur » (e-mail from settings.js, one value). */
async function renderFooter() {
  if (!footer) return;
  const { name, email } = SETTINGS.site.author;
  const locked = await resourcesLocked();
  footer.setAttribute('aria-label', t('footer.label'));
  clear(footer).append(h('div', { class: 'container wide row footer-row' },
    h('span', null, `© ${new Date().getFullYear()} ${name}`),
    resourcesLink(locked, { text: t('footer.resources') }),
    email ? h('a', mailProps(email, t('footer.reportSubject', { site: SETTINGS.site.name })), t('footer.report')) : null,
    email ? h('p', { class: 'footer-report' }, t('training.reportInvite'), ' ', h('span', { class: 'report-email' }, email)) : null));
}

function renderHeader(pathname = '/') {
  const inExam = /^\/exam\/[^/]+$/.test(pathname);
  const langSelect = h('select', {
    class: 'select compact', 'aria-label': t('common.language'),
    onChange: (e) => setLang(e.target.value),
  }, availableLanguages().map((l) => h('option', { value: l.code, selected: l.code === getLang() }, l.code.toUpperCase())));
  const themeMode = getPref('theme', 'auto');
  const themeIcon = { auto: 'contrast', light: 'sun', dark: 'moon' }[themeMode];
  const themeBtn = h('button', {
    type: 'button', class: 'btn btn-ghost btn-icon btn-sm',
    'aria-label': t('theme.toggle', { mode: t(`theme.${themeMode}`) }), title: t('theme.toggle', { mode: t(`theme.${themeMode}`) }),
    onClick: () => { cycleTheme(); renderHeader(pathname); },
  }, icon(themeIcon));

  clear(header).append(h('div', { class: 'container wide bar' },
    h('a', { class: 'brand', href: inExam ? undefined : '#/', 'aria-label': SETTINGS.site.name },
      h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, '∑'),
      h('span', { class: 'brand-text' }, SETTINGS.site.name.split(SETTINGS.site.separator)
        .flatMap((part, i) => (i ? [h('span', { class: 'dot' }, SETTINGS.site.separator), part] : [part])))),
    h('div', { class: 'header-actions' },
      inExam ? null : h('a', { class: 'btn btn-ghost btn-icon btn-sm', href: '#/search', 'aria-label': t('search.title'), title: t('search.title') }, icon('zoom')),
      inExam ? null : langSelect, themeBtn)));
}

async function renderDemoBanner(api) {
  if (!isDemo() || api.mode !== 'demo') return;
  document.body.classList.add('has-demo');
  const offline = h('input', { type: 'checkbox', checked: api.isSimulatedOffline(), onChange: (e) => { api.setSimulatedOffline(e.target.checked); window.dispatchEvent(new Event(e.target.checked ? 'offline' : 'online')); } });
  // Phone: one short line « ⚠ DÉMO » + a ⋯ button that opens the tools; desktop: everything visible.
  const more = h('button', { type: 'button', class: 'demo-more', 'aria-expanded': 'false', 'aria-label': t('demo.tools'), title: t('demo.tools'),
    onClick: () => { const open = banner.classList.toggle('open'); more.setAttribute('aria-expanded', String(open)); } }, '⋯');
  const banner = h('div', { class: 'demo-banner', role: 'note' },
    h('span', { class: 'demo-text' }, '⚠ ', h('span', { class: 'demo-long' }, t('demo.banner')), h('span', { class: 'demo-short' }, t('demo.short'))),
    more,
    h('span', { class: 'demo-tools' },
      h('label', { title: t('demo.offline') }, offline, icon('wifiOff'), h('span', { class: 'tool-label' }, t('demo.offline'))),
      h('button', { type: 'button', onClick: async () => {
        if (await confirmDialog({ title: t('demo.reset'), message: t('demo.resetConfirm'), danger: true })) {
          await api.resetDemo();
          toast(t('demo.done'), 'success');
          location.hash = '#/';
          location.reload();
        }
      }, title: t('demo.reset'), 'aria-label': t('demo.reset') }, icon('refresh'), h('span', { class: 'tool-label' }, t('demo.reset')))));
  clear(demoSlot).append(banner);
  const setH = () => document.documentElement.style.setProperty('--demo-h', `${banner.offsetHeight}px`);
  setH();
  new ResizeObserver(setH).observe(banner);
}

/**
 * Stand-in handed to the screens while the data layer loads.
 * Each call waits for the real API, then forwards to it. No screen of the
 * courses uses it: the exam screens, which do, are closed for now — so the
 * courses must never wait for it.
 */
function pendingApi(promise) {
  const forwards = new Map();
  return new Proxy({ mode: 'loading' }, {
    get(target, prop) {
      if (prop === 'then' || typeof prop === 'symbol') return undefined; // pas une promesse
      if (prop in target) return target[prop];
      if (!forwards.has(prop)) forwards.set(prop, async (...args) => (await promise)[prop](...args));
      return forwards.get(prop);
    },
  });
}

async function main() {
  // Dit au filet de securite d'index.html que l'application a demarre.
  document.body.dataset.booted = '1';
  document.dispatchEvent(new Event('mcf:booted'));
  renderHeader(location.hash.replace(/^#/, '').split('?')[0] || '/');
  document.querySelector('.skip-link').textContent = t('common.skipLink');
  // The data layer (mock or Supabase) is loaded IN THE BACKGROUND. Awaiting it here
  // used to add its whole module tree to the critical path of every page, including
  // the courses, which never read it: about half a second on a phone.
  const apiPromise = getApi().catch((err) => {
    // Unavailable (offline, or not configured). Courses and the public space still
    // work from cached files; anything needing data shows a clear message.
    console.warn('data layer unavailable', err);
    return unavailableApi(navigator.onLine ? 'config' : 'network');
  });
  let api = pendingApi(apiPromise);
  apiPromise.then((real) => { api = real; renderDemoBanner(real); });
  renderFooter();
  let currentPath = '/';
  const router = startRouter({ outlet, api, onRoute: (p) => { currentPath = p; renderHeader(p); } });
  // Le compteur de visites est FACULTATIF et ne doit jamais empêcher le site de
  // fonctionner. Il était importé statiquement : un bloqueur de publicités, qui
  // refuse tout fichier nommé « analytics », empêchait alors src/app.js de
  // s'exécuter et le site entier restait blanc (constaté le 2026-12-14 sur le
  // navigateur du professeur). Il est donc chargé à part, après coup, et toute
  // erreur est ignorée.
  import('./lib/visites.js')
    .then((m) => m.startAnalytics(SETTINGS.analytics.goatcounter))
    .catch(() => { /* compteur bloque ou absent : sans importance */ });
  onLangChange(() => {
    renderHeader(currentPath);
    renderDemoBanner(api);
    renderFooter();
    document.querySelector('.skip-link').textContent = t('common.skipLink');
    // Do not re-render the exam page (would restart its timers); everything else re-renders.
    if (!/^\/exam\/[^/]+$/.test(currentPath)) router.rerender();
  });
}

main();

// PWA: offline cache + installable. Not on file://, and not on localhost
// (so changes are always visible while developing; add ?sw=1 to test it locally).
const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && (!isLocal || location.search.includes('sw=1'))) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
