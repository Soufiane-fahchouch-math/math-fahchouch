// Node only : index.html doit précharger exactement les modules que le
// navigateur charge avant le premier affichage (les imports statiques de
// src/app.js). Sans cela, il les découvre niveau par niveau, ce qui coûte
// un aller-retour réseau par niveau — très lent sur un téléphone en 4G.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, assert } from './harness.js';
import { coreModules, readPreload } from '../tools/module-graph.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8');

describe('préchargement des modules', () => {
  test('index.html précharge tout le noyau, et rien d’autre', () => {
    assert.deepEqual(readPreload(html), coreModules(root),
      'lancer « node tools/update-preload.mjs »');
  });
  test('app.js n’est pas préchargé en double (il a déjà son <script>)', () => {
    assert.ok(!readPreload(html).includes('src/app.js'));
    assert.ok(html.includes('<script type="module" src="src/app.js"></script>'));
  });
  test('aucun module préchargé n’est absent du disque', () => {
    readPreload(html).forEach((m) => assert.ok(readFileSync(join(root, m), 'utf8').length > 0, m));
  });
});
