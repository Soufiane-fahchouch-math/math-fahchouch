// NE PAS renommer en « analytics » : les bloqueurs de publicites refusent ce mot
// dans un nom de fichier, et le compteur ne se chargerait jamais. Le site, lui,
// fonctionne sans : src/app.js importe ce fichier a part et ignore toute erreur.
// ─────────────────────────────────────────────────────────────
// VISIT COUNTER (GoatCounter) — invisible, no personal data.
//   • Nothing is shown on the site (no counter, no badge, no link).
//   • No cookie, no browser storage, no third-party script: the site itself sends
//     one small "pixel" request per page to SETTINGS.analytics.goatcounter.
//   • Only a CLEAN path is sent, e.g. "/niveau/sm/1bac": no query string, no
//     typed text, no answer, no name. A segment that is not a plain id
//     (letters, digits, dashes) is replaced by ":x"; at most 6 segments.
//   • Not counted: localhost / 127.0.0.1 / file:, automated browsers (tests),
//     "Do Not Track" on, or when the endpoint is empty in settings.
// To switch it off: set SETTINGS.analytics.goatcounter to ''.
// ─────────────────────────────────────────────────────────────

const SEGMENT_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;
const MAX_SEGMENTS = 6;

/** "#/niveau/sm/1bac?x=1" → "/niveau/sm/1bac"; anything unexpected → ":x". */
export function cleanPath(hash) {
  const raw = String(hash || '').replace(/^#/, '').split(/[?&#]/)[0];
  const segments = raw.split('/').filter(Boolean).slice(0, MAX_SEGMENTS)
    .map((s) => { let d; try { d = decodeURIComponent(s); } catch { d = ''; } return SEGMENT_RE.test(d) && d.length <= 40 ? d.toLowerCase() : ':x'; });
  return `/${segments.join('/')}`;
}

/** Should this browser be counted? (pure: everything comes from `env`) */
export function shouldCount({ endpoint, hostname, protocol, webdriver, doNotTrack } = {}) {
  if (!endpoint || !/^https:\/\//.test(endpoint)) return false;
  if (protocol === 'file:') return false;
  if (!hostname || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(hostname) || hostname.endsWith('.localhost')) return false;
  if (webdriver) return false;
  if (doNotTrack === '1' || doNotTrack === 'yes') return false;
  return true;
}

/** URL of the pixel for one page view (path only + a cache-buster). */
export function pixelUrl(endpoint, path, rnd = Math.random().toString(36).slice(2, 10)) {
  return `${endpoint}?p=${encodeURIComponent(path)}&rnd=${rnd}`;
}

/** Starts counting in the browser: the first page, then every route change. */
export function startAnalytics(endpoint) {
  if (typeof window === 'undefined') return;
  const env = {
    endpoint,
    hostname: location.hostname,
    protocol: location.protocol,
    webdriver: navigator.webdriver === true,
    doNotTrack: navigator.doNotTrack || window.doNotTrack,
  };
  if (!shouldCount(env)) return;
  let last = null;
  const send = () => {
    const path = cleanPath(location.hash);
    if (path === last) return;
    last = path;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = pixelUrl(endpoint, path);
  };
  send();
  window.addEventListener('hashchange', send);
}
