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
    const screen = src('src/screens/niveauDevoir.js');
    assert.ok(screen.includes("'maison'") && screen.includes("'surveille'"));
    assert.ok(screen.includes("t('level.dsSoon')"), 'Devoir surveillé shows « Bientôt »');
  });
  test('DS 2: the two subjects are listed under Devoir surveillé, without correction, and not under Devoir maison', async () => {
    const { levelDevoirs, validateResources } = await import('../src/lib/resources.js');
    const cat = JSON.parse(src('resources/catalog.json'));
    assert.deepEqual(validateResources(cat), []);
    const ds = levelDevoirs(cat, 'sm', '1bac', 'devoir-surveille');
    assert.deepEqual(ds.map((d) => d.id), ['ds2-1', 'ds2-2']);
    assert.ok(ds.every((d) => d.title === 'DS 2'), 'no A / E in the name (teacher, 2026-12-30)');
    assert.ok(ds.every((d) => d.file && d.correction === undefined));
    assert.ok(levelDevoirs(cat, 'sm', '1bac').every((d) => d.type === 'devoir'));
    const withCorrection = { ...cat, items: [{ ...ds[0], correction: { availableFrom: '2027-01-01', file: 'files/1bac/x.pdf' } }] };
    assert.equal(validateResources(withCorrection).length, 1, 'a devoir surveillé never carries a correction');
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
    const a = src('src/lib/visites.js');
    for (const bad of ['document.cookie', 'localStorage', 'sessionStorage', 'gc.zgo.at', 'appendChild', 'location.search', 'document.title']) {
      assert.ok(!a.includes(bad), bad);
    }
    assert.ok(src('src/app.js').includes('startAnalytics(SETTINGS.analytics.goatcounter)'));
  });
});

describe('level page: three equal choices', () => {
  const src = (p) => readFileSync(join(root, p), 'utf8');
  test('the screen draws levelChoices with no gradient card, icon tile or contrôle card', () => {
    const s = src('src/screens/niveau.js');
    const render = s.slice(s.indexOf('export async function render'));
    assert.ok(render.includes('levelChoices('));
    for (const bad of ['card-hero', 'icon-tile', '#/controle']) assert.ok(!render.includes(bad), bad);
  });
  test('series route exists, before the old semester redirects, and the screen is precached', () => {
    const router = src('src/router.js');
    const i = router.indexOf("path: '/niveau/:f/:n/series'");
    assert.ok(i > 0 && i < router.indexOf("path: '/niveau/:f/:n/:s'"));
    assert.ok(src('sw.js').includes("'src/screens/series.js'"));
  });
  test('typing the address of a closed section gives « Bientôt disponible »', () => {
    assert.ok(src('src/screens/series.js').includes('soonPage('));
    assert.ok(src('src/screens/niveauDevoir.js').includes('!levelDevoirs('));
  });
  test('the wording, in French and English', async () => {
    const { default: fr } = await import('../src/i18n/locales/fr.js');
    const { default: en } = await import('../src/i18n/locales/en.js');
    assert.equal(fr.level.trainTitle, 'Entraînement de cours');
    assert.equal(fr.level.trainText, 'Questions à choix multiples avec indice et correction détaillée. Sans code, sans compte.');
    assert.equal(fr.level.seriesTitle, "Séries d'exercices");
    assert.equal(fr.level.seriesText, 'Exercices à chercher et rédiger, avec corrections.');
    assert.equal(fr.level.devoirText, 'Les devoirs maison du professeur.');
    for (const k of ['seriesTitle', 'seriesText', 'seriesCorrection', 'seriesOpen']) assert.ok(fr.level[k] && en.level[k], k);
  });
});
