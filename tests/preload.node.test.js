// Node only : index.html doit précharger exactement les modules que le
// navigateur charge avant le premier affichage (les imports statiques de
// src/app.js). Sans cela, il les découvre niveau par niveau, ce qui coûte
// un aller-retour réseau par niveau — très lent sur un téléphone en 4G.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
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

// KaTeX est servi depuis le dépôt, plus depuis cdn.jsdelivr.net : ce CDN a été
// injoignable depuis la connexion du professeur le 2026-12-14, et peut l'être
// chez un élève. Le site ne doit donc plus dépendre d'aucun serveur étranger.
describe('KaTeX en copie locale', () => {
  test('aucune page ne charge quoi que ce soit depuis un serveur etranger', () => {
    // On cherche une ADRESSE chargee, pas le mot : un commentaire qui explique
    // pourquoi on a quitte le CDN reste le bienvenu.
    for (const f of ['index.html', 'tools/review.html', 'sw.js', 'styleguide/index.html']) {
      const src = readFileSync(join(root, f), 'utf8');
      const externes = [...src.matchAll(/(?:src|href)=["']https?:\/\/([^"'/]+)/g)].map((m) => m[1]);
      assert.deepEqual(externes, [], `${f} charge depuis ${externes}`);
    }
  });
  test('index.html charge le KaTeX du dépôt', () => {
    assert.ok(html.includes('href="vendor/katex/katex.min.css"'));
    assert.ok(html.includes('src="vendor/katex/katex.min.js"'));
  });
  test('tous les fichiers KaTeX précachés existent vraiment', () => {
    const sw = readFileSync(join(root, 'sw.js'), 'utf8');
    const cites = [...sw.matchAll(/\$\{KATEX\}([^`]+)`/g)].map((m) => m[1]);
    assert.ok(cites.length >= 22, `attendu CSS + JS + 20 polices, trouvé ${cites.length}`);
    cites.forEach((f) => assert.ok(existsSync(join(root, 'vendor/katex', f)), f));
  });
  test('la licence MIT de KaTeX est conservée', () => {
    assert.ok(readFileSync(join(root, 'vendor/katex/LICENSE'), 'utf8').includes('MIT License'));
  });
});

// Le 2026-12-14, la connexion du professeur a lâché pendant le chargement :
// src/app.js n'a jamais pu s'exécuter, et la page est restée sur son rond de
// chargement, sans un mot d'explication. Un filet de sécurité doit l'éviter.
describe('filet de sécurité au démarrage', () => {
  const app = readFileSync(join(root, 'src/app.js'), 'utf8');
  test('index.html surveille le démarrage et propose de réessayer', () => {
    assert.ok(html.includes("dataset.booted"), 'index.html doit vérifier le démarrage');
    assert.ok(html.includes('id="relancer"'), 'il faut un bouton Réessayer');
    assert.ok(/location\.reload\(\)/.test(html));
  });
  test('le message ne dépend d’aucun fichier de langue (ce sont eux qui peuvent manquer)', () => {
    const bloc = html.slice(html.indexOf('var DELAI'), html.indexOf('</script>', html.indexOf('var DELAI')));
    assert.ok(bloc.includes('pas pu se charger'), 'phrase française écrite sur place');
    assert.ok(bloc.includes('could not load'), 'phrase anglaise écrite sur place');
    assert.ok(!bloc.includes("t('"), 'ce bloc ne doit pas appeler la traduction');
  });
  test('app.js signale bien son démarrage', () => {
    assert.ok(app.includes("dataset.booted = '1'"));
    assert.ok(app.includes("mcf:booted"));
    assert.ok(app.indexOf("dataset.booted") < app.indexOf('renderHeader(location.hash'),
      'le signal doit partir dès la première ligne de main()');
  });
});

// Quand le navigateur a gardé un mélange d'ancienne et de nouvelle version, plus
// rien ne démarre : il faut une page de secours qui ne dépende de RIEN.
describe('page de réparation', () => {
  const rep = readFileSync(join(root, 'reparer.html'), 'utf8');
  test('elle ne dépend d’aucun fichier du site ni d’aucun serveur', () => {
    const liens = [...rep.matchAll(/(?:src|href)=["']([^"']+)/g)].map((m) => m[1]);
    assert.deepEqual(liens, [], `reparer.html doit être autonome, or elle charge ${liens}`);
    assert.ok(!rep.includes('type="module"'), 'pas de module : il pourrait ne pas se charger');
  });
  test('elle retire les copies hors connexion et vide les caches', () => {
    assert.ok(rep.includes('getRegistrations'));
    assert.ok(rep.includes('unregister'));
    assert.ok(rep.includes('caches.delete'));
  });
  test('elle ne touche pas à la progression des élèves', () => {
    // On regarde le CODE, pas les commentaires : expliquer où est rangée la
    // progression est utile, y toucher ne l'est pas.
    const code = rep.replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(!/localStorage|sessionStorage|indexedDB/.test(code),
      'reparer.html ne doit jamais effacer la progression');
  });
  test('build-site.sh la publie', () => {
    assert.ok(readFileSync(join(root, 'tools/build-site.sh'), 'utf8').includes('reparer.html'));
  });
});

// Le 2026-12-14, le site était BLANC dans le Chrome du professeur : son bloqueur
// de publicités refusait src/lib/analytics.js, que src/app.js importait
// statiquement — un seul fichier bloqué tuait tout le site, pour lui comme pour
// tout élève équipé d'un bloqueur. Le compteur de visites est facultatif : il ne
// doit jamais se trouver sur le chemin du démarrage.
describe('le compteur de visites ne peut pas casser le site', () => {
  const app = readFileSync(join(root, 'src/app.js'), 'utf8');
  test('aucun fichier ne s’appelle « analytics » (mot refusé par les bloqueurs)', () => {
    const walk = (d) => readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
    const fautifs = walk(join(root, 'src')).filter((p) => /analytics/i.test(p));
    assert.deepEqual(fautifs, [], 'renommer : un bloqueur refuserait ce fichier');
  });
  test('app.js ne l’importe pas statiquement', () => {
    // « import ... from » = statique ; « import( » = dynamique, c'est ce qu'on veut.
    assert.ok(!/^\s*import\s+[^\n]*visites\.js/m.test(app),
      'le compteur doit être chargé par import() et non en haut du fichier');
    assert.ok(app.includes("import('./lib/visites.js')"), 'il doit être chargé à part');
  });
  test('et toute erreur de son chargement est ignorée', () => {
    const bloc = app.slice(app.indexOf("import('./lib/visites.js')"));
    assert.ok(/\.catch\(/.test(bloc.slice(0, 300)), 'il faut un .catch()');
  });
  test('il n’est donc pas dans la liste de préchargement', () => {
    assert.ok(!readPreload(html).some((m) => /visites|analytics/.test(m)));
  });
});
