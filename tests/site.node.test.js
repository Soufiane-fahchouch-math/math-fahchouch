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
