// Node only: the service worker must precache every app file (offline courses),
// and must never cache API calls (exams are online-only).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, assert } from './harness.js';
import { COURSES_CACHE } from '../src/courses/repo.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

describe('service worker', () => {
  test('every file of src/ is precached (so courses open offline)', () => {
    const missing = walk(join(root, 'src')).map((p) => relative(root, p).split(sep).join('/'))
      .filter((p) => !sw.includes(`'${p}'`));
    assert.deepEqual(missing, [], `add to CORE in sw.js: ${missing}`);
  });
  test('API / Supabase calls are never cached', () => {
    assert.ok(/isApiCall\(url\)\) return;/.test(sw));
    ['supabase.co', '/rest/v1/', '/auth/v1/'].forEach((s) => assert.ok(sw.includes(s), s));
  });
  test('course cache name is shared with the page', () => {
    assert.ok(sw.includes(`const COURSES_CACHE = '${COURSES_CACHE}'`));
  });
});
