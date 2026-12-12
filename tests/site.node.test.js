// Site identity: the name is written ONLY in src/config/settings.js (Node only).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, assert } from './harness.js';
import { SETTINGS } from '../src/config/settings.js';
import { applySiteSettings, FILES } from '../tools/apply-site-settings.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

describe('site name in one place', () => {
  test('no source file except settings.js contains the site name', () => {
    const offenders = walk(join(root, 'src')).concat(FILES.map((f) => join(root, f)))
      .filter((p) => !p.endsWith('settings.js'))
      .filter((p) => readFileSync(p, 'utf8').includes(SETTINGS.site.name));
    assert.deepEqual(offenders, []);
  });
  test('deploy step fills every placeholder (HTML and JSON)', () => {
    for (const f of FILES) {
      const out = applySiteSettings(readFileSync(join(root, f), 'utf8'), { json: f.endsWith('.webmanifest') });
      assert.ok(!/%SITE_[A-Z_]+%/.test(out), f);
      if (f.endsWith('.webmanifest')) assert.equal(JSON.parse(out).name, SETTINGS.site.name);
      if (f === 'index.html') assert.ok(out.includes(`<title>${SETTINGS.site.name}</title>`));
    }
  });
});

describe('level « Devoir » card: Devoir maison / Devoir surveillé', () => {
  const src = (p) => readFileSync(join(root, p), 'utf8');
  test('routes exist and come before the old semester redirects', () => {
    const router = src('src/router.js');
    const iDev = router.indexOf("path: '/niveau/:f/:n/devoir'");
    const iKind = router.indexOf("path: '/niveau/:f/:n/devoir/:kind'");
    const iOld = router.indexOf("path: '/niveau/:f/:n/:s'");
    assert.ok(iDev > 0 && iKind > 0 && iDev < iOld && iKind < iOld, 'devoir routes before /niveau/:f/:n/:s');
    assert.ok(src('sw.js').includes("'src/screens/niveauDevoir.js'"), 'screen precached');
  });
  test('the level page links to the choice; the choice offers maison and surveillé', () => {
    assert.ok(src('src/screens/niveau.js').includes('/devoir`'), 'Devoir card → #/niveau/:f/:n/devoir');
    const screen = src('src/screens/niveauDevoir.js');
    assert.ok(screen.includes("'maison'") && screen.includes("'surveille'"));
    assert.ok(screen.includes("t('level.dsSoon')"), 'Devoir surveillé shows « Bientôt »');
  });
  test('no due date on the devoir cards', () => {
    for (const f of ['src/screens/niveau.js', 'src/screens/niveauDevoir.js']) {
      const s = src(f);
      assert.ok(!s.includes('dueDate') && !s.includes('devoirDue'), f);
    }
  });
  test('every new text exists in French and English', async () => {
    const { default: fr } = await import('../src/i18n/locales/fr.js');
    const { default: en } = await import('../src/i18n/locales/en.js');
    for (const k of ['devoirTitle', 'devoirText', 'devoirChoose', 'dmTitle', 'dmText', 'dsTitle', 'dsText', 'dsSoon', 'dmEmpty', 'devoirCta']) {
      assert.ok(fr.level?.[k] && en.level?.[k], k);
    }
  });
});

describe('visit counter is invisible and loads no third-party script', () => {
  const src = (p) => readFileSync(join(root, p), 'utf8');
  test('no external counter script, nothing visible, no cookie or storage', () => {
    assert.ok(!src('index.html').includes('goatcounter') && !src('index.html').includes('gc.zgo.at'), 'no script tag in index.html');
    const a = src('src/lib/analytics.js');
    for (const bad of ['document.cookie', 'localStorage', 'sessionStorage', 'gc.zgo.at', 'appendChild', 'location.search', 'document.title']) {
      assert.ok(!a.includes(bad), bad);
    }
    assert.ok(src('src/app.js').includes('startAnalytics(SETTINGS.analytics.goatcounter)'));
  });
});
