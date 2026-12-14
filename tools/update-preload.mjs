// Réécrit le bloc <link rel="modulepreload"> d'index.html à partir du code.
// À relancer après avoir ajouté ou retiré un import statique dans src/app.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coreModules, applyPreload, readPreload } from './module-graph.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const page = join(root, 'index.html');
const modules = coreModules(root);
const avant = readFileSync(page, 'utf8');
const apres = applyPreload(avant, modules);
if (process.argv.includes('--check')) {
  const ok = JSON.stringify(readPreload(avant)) === JSON.stringify(modules);
  console.log(ok ? `✓ index.html précharge les ${modules.length} modules du noyau.`
                 : '✗ index.html n’est plus à jour : lancer « node tools/update-preload.mjs ».');
  process.exit(ok ? 0 : 1);
}
writeFileSync(page, apres);
console.log(`index.html : ${modules.length} modules préchargés.`);
