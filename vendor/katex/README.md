# KaTeX 0.16.11 — copie locale

Le rendu des maths ne dépend plus d'un serveur étranger (`cdn.jsdelivr.net`).
Ce CDN a été **injoignable depuis la connexion du professeur le 2026-12-14**, ce qui
affichait les formules en texte brut ; et un élève dont le réseau le bloque aurait eu
le même problème. Une copie locale supprime la dépendance et complète le mode hors-ligne.

- Version : **0.16.11** (la même qu'avant, à l'identique).
- Origine : `npm pack katex@0.16.11`, registre npm officiel.
- Licence : MIT — voir `LICENSE`, conservée telle quelle.
- Contenu : `katex.min.css`, `katex.min.js`, et `fonts/*.woff2` (20 fichiers).
  Les variantes `.woff` et `.ttf` ne sont PAS copiées : tout navigateur sorti depuis
  2016 lit le woff2 et ne demande jamais les autres.

## Pour changer de version

1. `npm pack katex@<version>` dans un dossier vide.
2. Copier `dist/katex.min.css`, `dist/katex.min.js`, `dist/fonts/*.woff2` et `LICENSE` ici.
3. Mettre à jour `KATEX_VERSION` dans `sw.js` et y monter `CACHE_VERSION` d'un cran.
4. `node tests/run.mjs` : un test vérifie que le cache hors-ligne liste bien ces fichiers.
