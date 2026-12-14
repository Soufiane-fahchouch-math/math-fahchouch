// Node runner:  node tests/run.mjs   (exit code 1 if a test fails)
import './all.js';
import './templates.node.test.js'; // Node only (reads files)
import './sql.node.test.js'; // Node only (reads SQL files)
import './site.node.test.js'; // Node only
import './courses.node.test.js'; // Node only (reads courses/)
import './sw.node.test.js'; // Node only
import './preload.node.test.js'; // Node only (lit index.html)
import './ci.node.test.js'; // Node only (CI scripts exist and are committed)
import './draft-preview.node.test.js'; // Node only (drafts preview never published)
import './approval.node.test.js'; // Node only (question-by-question approval, closed teacher space)
import { runAll } from './harness.js';

const { passed, failed, results } = await runAll();
for (const r of results) {
  if (r.ok) console.log(`  ✓ ${r.name}`);
  else console.log(`  ✗ ${r.name}\n${r.error.split('\n').map((l) => `      ${l}`).join('\n')}`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
