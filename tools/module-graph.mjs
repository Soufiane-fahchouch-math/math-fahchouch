// Le graphe des modules que le navigateur DOIT charger avant d'afficher
// quoi que ce soit : les imports statiques de src/app.js, en cascade.
//
// Sans aide, le navigateur les découvre niveau par niveau : il lit app.js,
// puis demande ses imports, puis les imports de ceux-là… Chaque niveau coûte
// un aller-retour réseau, ce qui se voit surtout sur un téléphone en 4G.
// index.html liste donc ces modules en <link rel="modulepreload">, et le
// navigateur les demande TOUS en même temps, dès la première ligne de la page.
//
// tests/preload.node.test.js vérifie que la liste d'index.html est exactement
// celle que ce fichier calcule : elle ne peut donc pas se périmer en silence.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';

const IMPORT_STATIQUE = /^\s*(?:import|export)\b[^;\n]*?from\s+['"]([^'"]+)['"]/gm;
const IMPORT_NU = /^\s*import\s+['"]([^'"]+)['"]/gm;

const enUrl = (p) => p.split(sep).join('/');

function cibles(source) {
  const out = [];
  for (const re of [IMPORT_STATIQUE, IMPORT_NU]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(source))) out.push(m[1]);
  }
  return out;
}

/**
 * Les modules à précharger, chemins relatifs à la racine du site, triés.
 * `entree` est relatif à la racine (par défaut src/app.js).
 */
export function coreModules(root, entree = 'src/app.js') {
  const vus = new Set();
  const pile = [normalize(join(root, entree))];
  while (pile.length) {
    const fichier = pile.pop();
    const cle = enUrl(relative(root, fichier));
    if (vus.has(cle) || !existsSync(fichier)) continue;
    vus.add(cle);
    for (const c of cibles(readFileSync(fichier, 'utf8'))) {
      if (!c.startsWith('.')) continue; // jamais de CDN ni de paquet externe
      pile.push(normalize(join(dirname(fichier), c)));
    }
  }
  vus.delete(enUrl(entree)); // app.js est déjà chargé par <script type="module">
  return [...vus].sort();
}

/** Les lignes <link> à écrire dans index.html, indentées comme le reste. */
export function preloadLines(modules, indent = '  ') {
  return modules.map((m) => `${indent}<link rel="modulepreload" href="${m}">`).join('\n');
}

export const PRELOAD_DEBUT = '<!-- modulepreload: généré par tools/module-graph.mjs -->';
export const PRELOAD_FIN = '<!-- fin modulepreload -->';

/** Remplace le bloc de préchargement d'un index.html par celui des modules donnés. */
export function applyPreload(html, modules, indent = '  ') {
  const bloc = `${indent}${PRELOAD_DEBUT}\n${preloadLines(modules, indent)}\n${indent}${PRELOAD_FIN}`;
  const re = new RegExp(`[ \\t]*${PRELOAD_DEBUT}[\\s\\S]*?${PRELOAD_FIN}`);
  if (re.test(html)) return html.replace(re, bloc);
  return html.replace(/([ \t]*<link rel="stylesheet" href="src\/styles\/tokens\.css">)/,
                      `${bloc}\n\n$1`);
}

/** La liste telle qu'elle est écrite dans un index.html. */
export function readPreload(html) {
  return [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
}
