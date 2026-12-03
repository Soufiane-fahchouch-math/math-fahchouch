// The LOCAL drafts preview (python tools/serve.py --drafts) must be impossible to publish by mistake.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, assert } from './harness.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const TOKEN = 'mcf-draft-preview';
const PUBLISHED = ['index.html', 'manifest.webmanifest', 'sw.js', 'config.js', 'src', 'assets', 'styleguide', 'practice-bank', 'courses', 'resources', 'devoirs', 'demo'];
const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : [p]);

describe('drafts preview: never published', () => {
  test('nothing that gets published mentions the preview token', () => {
    const hits = PUBLISHED.map((p) => join(ROOT, p)).filter(existsSync).flatMap(walk)
      .filter((f) => !/\.(png|jpg|jpeg|ico|woff2?)$/i.test(f))
      .filter((f) => readFileSync(f, 'utf8').includes(TOKEN));
    assert.deepEqual(hits, []);
  });
  test('build-site.sh copies neither tools/ nor drafts/, and runs the check', () => {
    const sh = read('tools/build-site.sh');
    const copies = sh.split('\n').filter((l) => /^\s*cp\s/.test(l)).join('\n');
    assert.ok(!/\btools\b|\bdrafts\b/.test(copies), 'cp must not copy tools/ or drafts/');
    assert.ok(sh.includes('check-no-draft-preview.sh _site'), 'build must run the draft-preview check');
  });
  test('the check script and the CI step exist', () => {
    assert.ok(existsSync(join(ROOT, 'tools/check-no-draft-preview.sh')));
    const wf = read('.github/workflows/deploy.yml');
    assert.ok(wf.includes('check-no-draft-preview.sh _site'));
    assert.ok(wf.includes('test_draft_preview.py'));
  });
  test('the preview is read-only and refuses CI (serve.py)', () => {
    const py = read('tools/serve.py');
    assert.ok(py.includes('GITHUB_ACTIONS') && py.includes('refusé'));
    const mod = read('tools/draft_preview.py');
    assert.ok(!/write_text|write_bytes|open\([^)]*['"]w/.test(mod), 'draft_preview.py must never write files');
  });
  test('the workflows and the build never start serve.py --drafts', () => {
    const files = [read('tools/build-site.sh'), read('.github/workflows/deploy.yml'), read('.github/workflows/keep-alive.yml')];
    assert.ok(files.every((t) => !/serve\.py[^\n]*--drafts/.test(t)));
  });
});
