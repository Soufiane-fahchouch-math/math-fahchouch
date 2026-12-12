// ─────────────────────────────────────────────────────────────
// SERVICE WORKER — installable site + offline reading.
//  • Site files: network first (always fresh when online), cache as fallback.
//    Every app file is precached so the COURSES work offline after the first visit.
//  • Course files (courses/*.json): also stored in the 'mcf-courses' cache by
//    the courses page (src/courses/repo.js → prefetchAllCourses).
//  • KaTeX from the CDN (pinned version): cache first (never changes).
//  • EXAMS are ONLINE ONLY: Supabase / API calls are never cached, and the
//    exam screens refuse to start without network.
// Bump CACHE_VERSION when the list below changes (a test checks the list).
// ─────────────────────────────────────────────────────────────
const CACHE_VERSION = 'mcf-v22';
const COURSES_CACHE = 'mcf-courses';
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';

const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'config.js',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'practice-bank/skills.json',
  'practice-bank/bank.json',
  'courses/catalog.json',
  'resources/catalog.json',
  'devoirs/catalog.json',
  // app modules (keep in sync with src/: tests/sw.node.test.js fails otherwise)
  'src/api/contract.js',
  'src/api/index.js',
  'src/api/mock.js',
  'src/api/supabase.js',
  'src/app.js',
  'src/config/settings.js',
  'src/courses/homeProgress.js',
  'src/courses/lessonExtras.js',
  'src/courses/progress.js',
  'src/courses/repo.js',
  'src/courses/search.js',
  'src/i18n/i18n.js',
  'src/i18n/locales/en.js',
  'src/i18n/locales/fr.js',
  'src/i18n/locales/index.js',
  'src/lib/controlDemo.js',
  'src/lib/courses.js',
  'src/lib/csv.js',
  'src/lib/devoirs.js',
  'src/lib/encouragement.js',
  'src/lib/leaveTab.js',
  'src/lib/mastery.js',
  'src/lib/offlineQueue.js',
  'src/lib/practiceSession.js',
  'src/lib/programme.js',
  'src/lib/questionImport.js',
  'src/lib/resources.js',
  'src/lib/analytics.js',
  'src/lib/rescoring.js',
  'src/lib/scoring.js',
  'src/lib/shuffle.js',
  'src/lib/stats.js',
  'src/lib/timer.js',
  'src/router.js',
  'src/screens/controlDemo.js',
  'src/screens/courses.js',
  'src/screens/devoirs.js',
  'src/screens/exam.js',
  'src/screens/examNotice.js',
  'src/screens/fiche.js',
  'src/screens/home.js',
  'src/screens/lesson.js',
  'src/screens/login.js',
  'src/screens/niveau.js',
  'src/screens/niveauDevoir.js',
  'src/screens/entrainement.js',
  'src/screens/soon.js',
  'src/screens/nationalExams.js',
  'src/screens/paper.js',
  'src/screens/practice.js',
  'src/screens/publicPractice.js',
  'src/screens/resources.js',
  'src/screens/result.js',
  'src/screens/search.js',
  'src/screens/studentHome.js',
  'src/screens/styleguide.js',
  'src/screens/teacher.js',
  'src/screens/teacherReview.js',
  'src/screens/training.js',
  'src/styles/base.css',
  'src/styles/components.css',
  'src/styles/screens.css',
  'src/styles/tokens.css',
  'src/ui/components.js',
  'src/ui/courseBlocks.js',
  'src/ui/dom.js',
  'src/ui/icons.js',
  'src/ui/math.js',
  'src/ui/practiceRunner.js',
  'src/ui/prefs.js',
  'src/ui/qcmCard.js',
  'src/ui/question.js',
  'src/ui/trainingRunner.js',
  // maths rendering
  `${KATEX}katex.min.css`,
  `${KATEX}katex.min.js`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(CORE.map((url) => cache.add(new Request(url, { cache: 'no-cache' })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION && k !== COURSES_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isApiCall(url) {
  return url.hostname.endsWith('supabase.co') || url.pathname.includes('/rest/v1/') || url.pathname.includes('/auth/v1/') || url.pathname.includes('/functions/v1/');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isApiCall(url)) return; // exams & accounts: always live, never cached

  if (req.url.startsWith(KATEX)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE_VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  if (url.origin !== self.location.origin) return;
  const isCourse = url.pathname.includes('/courses/');
  event.respondWith(
    // cache: 'no-cache' = always ask the server if the file changed (cheap 304),
    // so a new version of the site is visible right after deployment.
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(isCourse ? COURSES_CACHE : CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
