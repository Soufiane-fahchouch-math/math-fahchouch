// Device preferences (theme, font size…). localStorage can be blocked
// (private mode), so every access is wrapped and has a default.
const PREFIX = 'mcf.';

export function getPref(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function setPref(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* ignore */ }
}

// ── Theme: 'auto' (follow the phone) | 'light' | 'dark' ──
export function applyTheme(theme = getPref('theme', 'auto')) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
  else root.removeAttribute('data-theme');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    meta.setAttribute('content', dark ? '#0c0f1f' : '#4338ca');
  }
}

export function cycleTheme() {
  const order = ['auto', 'light', 'dark'];
  const next = order[(order.indexOf(getPref('theme', 'auto')) + 1) % order.length];
  setPref('theme', next);
  applyTheme(next);
  return next;
}
