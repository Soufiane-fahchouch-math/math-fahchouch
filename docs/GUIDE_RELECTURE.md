# Guide : relire et approuver les questions (une par une)

**Règle :** les élèves ne voient **que** les questions que vous avez approuvées. Un brouillon n'est **jamais** publié (la CI bloque le déploiement sinon).

## Où sont les questions ?

| Dossier | Contenu | Publié aux élèves ? |
|---|---|---|
| `drafts/…/partie-1-ensembles.json` | toutes les questions (brouillons compris) | **non, jamais** |
| `drafts/approved.json` | la liste des questions que vous avez approuvées | non |
| `courses/…/partie-1-ensembles.json` | **généré** : questions approuvées seulement | oui |

Ne modifiez jamais `courses/…/partie-*.json` à la main : il est régénéré.

## Approuver avec la page de relecture (le plus simple)

1. Dans le dossier du projet, lancez : `python tools/serve.py`
2. Ouvrez **http://localhost:8080/tools/review.html** (cette page n'existe que sur votre ordinateur, elle n'est jamais mise en ligne).
3. Pour chaque question : lisez l'énoncé, les 6 choix (la bonne réponse est en vert ✓), l'indice, les erreurs fréquentes et la correction. Si tout est juste : **Approuver**. Sinon : notez l'id (ex. `p1-1-q3`) et ce qu'il faut corriger, et demandez la correction.
4. Case « À relire seulement » : cache ce qui est déjà approuvé.
5. Chaque clic met à jour `drafts/approved.json` et régénère `courses/` automatiquement.
6. Pour mettre en ligne : commit + push (ou demandez-le à Claude). Le site se met à jour en ~2 minutes.

## Approuver en ligne de commande (autre possibilité)

```
node tools/publish-approved.mjs --list                 état de chaque question
node tools/publish-approved.mjs --approve p1-1-q1      approuver (plusieurs ids possibles)
node tools/publish-approved.mjs --unapprove p1-1-q1    retirer l'approbation
node tools/publish-approved.mjs                        régénérer courses/
```

## Voir TOUS les brouillons comme les élèves (aperçu local)

```
python tools/serve.py --drafts
```

Puis ouvrez **http://localhost:8090/** (≠ 8080, le site normal). Le site s'affiche avec **toutes** les questions des Parties 1 à 4, chacune avec un petit badge **« brouillon »** et son identifiant (ex. `p1-1-q2`) ; un bandeau orange rappelle « MODE BROUILLONS ». Chemin : 1ère Bac SM → Semestre 1 → Entraînement → Ensembles et applications.

- **Lecture seule** : rien n'est écrit sur le disque, **rien n'est approuvé** (la page de relecture et les approbations sont désactivées dans ce mode). Pour approuver : `python tools/serve.py` (sans `--drafts`) puis `tools/review.html`.
- Jamais publié : refusé dans la CI, absent de `_site/` (contrôle `tools/check-no-draft-preview.sh`, tests `tests/test_draft_preview.py` et `tests/draft-preview.node.test.js`).
- Fermer : `Ctrl+C` dans la fenêtre du terminal.

## Une question modifiée après approbation

L'approbation garde une « empreinte » de la question. Si la question change ensuite (texte, choix, correction…), elle repasse **« à relire »** et disparaît du site jusqu'à votre nouvelle approbation. Vous ne publiez donc jamais un texte que vous n'avez pas lu.

## Une sous-partie sans question approuvée

Elle reste visible avec la mention **« Bientôt disponible »**. Un chapitre sans aucune question approuvée affiche aussi « Bientôt disponible ».

## Ajouter une Partie au site

Les Parties affichées sont celles listées dans `courses/<filière>/<niveau>/<matière>/index.json`. Pour en ajouter une : ajoutez son entrée dans `lessons` (son fichier doit exister dans `drafts/`), puis lancez `node tools/publish-approved.mjs`.

## Lire toutes les questions dans un PDF

Avant d'approuver quoi que ce soit, vous pouvez lire le chapitre entier au calme, sur papier ou sur téléphone :

```
python tools/drafts_pdf.py sm/1bac/maths/suites-numeriques
```

Pour relire au contraire ce qui est **déjà en ligne** chez les élèves :

```
python tools/drafts_pdf.py sm/1bac/maths/ensembles-applications --en-ligne
```

Le PDF est écrit dans `sources-private/relecture/` (dossier privé, jamais poussé sur GitHub). Il contient, pour chaque question : l'énoncé, les 6 choix avec la bonne réponse en vert, l'indice, la correction complète, les erreurs fréquentes et la vérification SymPy. **Lire le PDF n'approuve rien** : l'approbation se fait toujours dans `tools/review.html` ou avec `--approve`.

## Vérifications (CI)

- `node tools/validate-courses.mjs` : refuse toute question non approuvée dans `courses/`, vérifie les brouillons (`drafts/`) avec toutes les règles.
- `node tools/publish-approved.mjs --check` : échoue si `courses/` n'est pas exactement la version approuvée.
- `python tools/verify_math.py` : vérifie les calculs (SymPy) des brouillons et des questions publiées.
- `python tools/check_math_text.py` : refuse une formule `$...$` aux accolades déséquilibrées (KaTeX n'afficherait plus rien) et du gras Markdown `**...**` dans un texte affiché (les étoiles resteraient à l'écran).
- Le déploiement (`tools/build-site.sh`) ne copie jamais `drafts/` ni `tools/`, et échoue si le mode aperçu des brouillons (`--drafts`) se retrouve dans `_site/` (`tools/check-no-draft-preview.sh`).

**Rappel :** le plan gratuit n'a pas de sauvegarde automatique. Le dépôt GitHub garde l'historique de `drafts/` et de `drafts/approved.json`.
