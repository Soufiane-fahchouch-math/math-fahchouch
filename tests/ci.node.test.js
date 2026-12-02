// Node only: every script the CI workflows run must exist AND be tracked by git.
// (A file can exist locally but be hidden from git by .gitignore — this exact
//  bug once made CI fail with "command not found" while tests passed locally.)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, test, assert } from './harness.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const workflows = readdirSync(join(root, '.github/workflows')).filter((f) => f.endsWith('.yml'));

function tracked(path) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', path], { cwd: root, stdio: 'ignore' });
    return true;
  } catch { return false; }
}

describe('CI workflows', () => {
  for (const wf of workflows) {
    const text = readFileSync(join(root, '.github/workflows', wf), 'utf8');
    const refs = [...new Set([...text.matchAll(/\b((?:tools|tests)\/[\w.-]+\.(?:sh|mjs|js|py))\b/g)].map((m) => m[1]))];
    test(`${wf}: every referenced script exists and is committed`, () => {
      const missing = refs.filter((r) => !existsSync(join(root, r)));
      assert.deepEqual(missing, [], `missing on disk: ${missing}`);
      if (!existsSync(join(root, '.git'))) return; // e.g. a downloaded zip: git check not possible
      const untracked = refs.filter((r) => !tracked(r));
      assert.deepEqual(untracked, [], `not committed (check .gitignore): ${untracked}`);
    });
  }
});

describe('private sources stay private', () => {
  test('.gitignore hides sources-private/ and CI fails if a file in it is tracked', () => {
    const ignore = readFileSync(join(root, '.gitignore'), 'utf8').split(/\r?\n/);
    assert.ok(ignore.includes('sources-private/'), '.gitignore must contain sources-private/');
    const safety = readFileSync(join(root, 'tools/check-repo-safety.sh'), 'utf8');
    assert.ok(/git ls-files[^\n]*sources-private/.test(safety), 'check-repo-safety.sh must check sources-private/');
  });
});
