// Hash router (#/path) — works on GitHub Pages with no server config,
// under any base path (e.g. /math-fahchouch/).
// Each screen module exports: render(ctx) → Node | Promise<Node>
//                             title(ctx)? → string
// and may register cleanups with ctx.onCleanup(fn).
import { h, clear } from './ui/dom.js';
import { t } from './i18n/i18n.js';
import { notice } from './ui/components.js';
import { SETTINGS } from './config/settings.js';

const ROUTES = [
  { path: '/', load: () => import('./screens/home.js') },
  // Teacher / class space: CLOSED in this phase → « Bientôt disponible », no link anywhere.
  // The screens (login.js, studentHome.js, exam*.js, result.js, practice.js, publicPractice.js,
  // teacher.js) are kept for later. The real teacher space needs Supabase Auth with ONE
  // allowed account, enforced server-side by RLS, plus MFA (SPEC.md).
  { path: '/practice', load: () => import('./screens/soon.js') },
  { path: '/class', load: () => import('./screens/soon.js') },
  { path: '/student', load: () => import('./screens/soon.js') },
  { path: '/exam/:id/start', load: () => import('./screens/soon.js') },
  { path: '/exam/:id', load: () => import('./screens/soon.js') },
  { path: '/result/:id', load: () => import('./screens/soon.js') },
  { path: '/train/:skill', load: () => import('./screens/soon.js') },
  { path: '/teacher', load: () => import('./screens/soon.js') },
  { path: '/styleguide', load: () => import('./screens/styleguide.js') },
  // Courses (static files, work offline after the first visit)
  // Home (levels) → level (Entraînement / Contrôle 🔒 demo) → chapters
  // There is NO semester in the site: a level lists all its chapters, in order.
  // Locks are data: "locked": true on a level or a chapter in courses/catalog.json.
  { path: '/niveau/:f/:n', load: () => import('./screens/niveau.js') },
  { path: '/niveau/:f/:n/entrainement', load: () => import('./screens/entrainement.js') },
  { path: '/controle/:f/:n', load: () => import('./screens/controlDemo.js') },
  // Devoir: choice Devoir maison / Devoir surveillé (before the old /:s redirects).
  { path: '/niveau/:f/:n/devoir', load: () => import('./screens/niveauDevoir.js') },
  { path: '/niveau/:f/:n/devoir/:kind', load: () => import('./screens/niveauDevoir.js') },
  { path: '/niveau/:f/:n/series', load: () => import('./screens/series.js') },
  // Old addresses with a semester (#/niveau/sm/1bac/s1…), kept working for anyone
  // who bookmarked one: they lead to the same page without the semester.
  { path: '/niveau/:f/:n/:s/entrainement', redirect: ({ f, n }) => `/niveau/${f}/${n}/entrainement` },
  { path: '/niveau/:f/:n/:s', redirect: ({ f, n }) => `/niveau/${f}/${n}` },
  { path: '/controle/:f/:n/:s', redirect: ({ f, n }) => `/controle/${f}/${n}` },
  { path: '/entrainement/:f/:n/:m/:c', load: () => import('./screens/training.js') },
  { path: '/entrainement/:f/:n/:m/:c/run', load: () => import('./screens/training.js') },
  { path: '/devoirs', load: () => import('./screens/devoirs.js') },
  { path: '/devoir/:id', load: () => import('./screens/devoirs.js') },
  { path: '/courses', load: () => import('./screens/courses.js') },
  { path: '/courses/:f/:n/:m', load: () => import('./screens/courses.js') },
  { path: '/lesson/:f/:n/:m/:c/:l', load: () => import('./screens/lesson.js') },
  { path: '/fiche/:f/:n/:m/:c', load: () => import('./screens/fiche.js') },
  { path: '/search', load: () => import('./screens/search.js') },
  { path: '/ressources', load: () => import('./screens/resources.js') },
  { path: '/examens', load: () => import('./screens/nationalExams.js') },
  { path: '/sujet/:year/:id', load: () => import('./screens/paper.js') },
];

function match(pathname) {
  for (const route of ROUTES) {
    const keys = [];
    const re = new RegExp(`^${route.path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}/?$`);
    const m = pathname.match(re);
    if (m) return { route, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathname, qs = ''] = raw.split('?');
  return { pathname: pathname || '/', query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function navigate(path, { replace = false } = {}) {
  const target = `#${path}`;
  if (replace) history.replaceState(null, '', target);
  else if (location.hash !== target) { location.hash = target; return; }
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function startRouter({ outlet, api, onRoute }) {
  let cleanups = [];
  let renderId = 0;

  async function render() {
    const id = ++renderId;
    cleanups.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
    cleanups = [];
    const { pathname, query } = parseHash();
    const found = match(pathname);
    onRoute?.(pathname);
    clear(outlet).append(h('div', { class: 'spinner', role: 'status', 'aria-label': t('common.loading') }));
    try {
      if (!found) throw Object.assign(new Error('not found'), { code: 'not_found' });
      // An old address simply leads to its new one, without adding a history entry.
      if (found.route.redirect) { navigate(found.route.redirect(found.params), { replace: true }); return; }
      const mod = await found.route.load();
      const ctx = { params: found.params, query, api, navigate, onCleanup: (fn) => cleanups.push(fn), isCurrent: () => id === renderId };
      const node = await mod.render(ctx);
      if (id !== renderId) return; // a newer navigation happened meanwhile
      clear(outlet).append(node);
      const title = mod.title?.(ctx);
      document.title = title ? `${title} · ${SETTINGS.site.name}` : SETTINGS.site.name;
      const heading = outlet.querySelector('h1');
      if (heading && document.activeElement !== document.body) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
    } catch (err) {
      if (id !== renderId) return;
      console.error(err);
      const code = err?.code && t(`errors.${err.code}`) !== `errors.${err.code}` ? err.code : 'generic';
      clear(outlet).append(h('div', { class: 'container stack' },
        notice(t(`errors.${code}`), 'danger'),
        h('p', null, h('a', { href: '#/' }, t('common.home')))));
    }
  }

  window.addEventListener('hashchange', render);
  render();
  return { rerender: render };
}
