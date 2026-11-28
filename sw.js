// ─────────────────────────────────────────────────────────────
// SERVICE WORKER — makes the site installable and usable offline.
//  • Site files: network first (always fresh when online), cache as fallback.
//  • KaTeX from the CDN (pinned version): cache first (never changes).
//  • Supabase / any API call: NEVER cached (exam data must stay live).
// Bump CACHE_VERSION when the list of core files changes.
// ─────────────────────────────────────────────────────────────
const CACHE_VERSION = 'mcf-v1';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'config.js',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'src/app.js',
  'src/router.js',
  'src/styles/tokens.css',
  'src/styles/base.css',
  'src/styles/components.css',
  'src/styles/screens.css',
  'practice-bank/skills.json',
  'practice-bank/bank.json',
];
const CDN_PREFIX = 'https://cdn.jsdelivr.net/npm/katex@';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(CORE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co') || url.pathname.includes('/rest/v1/') || url.pathname.includes('/auth/v1/')) return;

  if (req.url.startsWith(CDN_PREFIX)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') caches.open(CACHE_VERSION).then((c) => c.put(req, res.clone()));
      return res;
    })));
    return;
  }

  if (url.origin !== self.location.origin) return;
  event.respondWith(
    // cache: 'no-cache' = always ask the server if the file changed (cheap 304),
    // so a new version of the site is visible right after deployment.
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE_VERSION).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
