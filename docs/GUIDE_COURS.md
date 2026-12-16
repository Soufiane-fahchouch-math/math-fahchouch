# Guide : ajouter des cours

Les cours sont **uniquement des fichiers JSON** dans le dossier `courses/`. Ajouter une leçon, un chapitre, une matière (Physique-Chimie…) ou un niveau **ne demande aucune modification du code**.

> Les cours sont publics (comme la banque d'entraînement). **Jamais de questions de contrôle ici.**

## 1. L'organisation

```
Filière → Niveau → Matière → Chapitre → Leçon → Paragraphe (§) → QCM
```

```
courses/
  catalog.json                         ← liste des filières, niveaux, matières
  sm/                                  ← filière (Sciences Mathématiques)
    1bac/                              ← niveau
      maths/                           ← matière
        index.json                     ← chapitres et leçons de la matière
        suites/                        ← un dossier par chapitre
          suites-arithmetiques.json    ← une leçon = un fichier
          fiche.json                   ← (facultatif) fiche résumé du chapitre
    2bac/maths/index.json
  schema/lesson.schema.json            ← schéma officiel d'une leçon (pour l'agent)
```

Les **identifiants** (`id`) : minuscules, chiffres et tirets, sans accent (`suites-arithmetiques`, `1bac`, `pc`).

## 2. Ajouter une leçon (cas le plus fréquent)

1. Créez le fichier `courses/<filière>/<niveau>/<matière>/<chapitre>/<id-leçon>.json` (partez de `templates/lesson-template.json`).
2. Ajoutez la leçon dans `index.json` de la matière :
   ```json
   { "id": "suites-geometriques", "number": 2,
     "title": { "fr": "Suites géométriques", "en": "Geometric sequences" },
     "file": "suites/suites-geometriques.json" }
   ```
3. Vérifiez : `node tools/validate-courses.mjs` → doit afficher **✓ Cours valides**.

## 3. Ajouter un chapitre / une matière / un niveau / une filière

- **Chapitre** : dans `index.json`, ajoutez `{ "id": "limites", "number": 2, "title": {…}, "lessons": [ … ] }` et créez le dossier `limites/`.
- **Matière** (ex. Physique-Chimie en 1BAC SM) : dans `catalog.json`, sous le niveau, ajoutez
  `{ "id": "pc", "label": { "fr": "Physique-Chimie", "en": "Physics-Chemistry" }, "icon": "⚛", "index": "sm/1bac/pc/index.json" }`
  puis créez `courses/sm/1bac/pc/index.json` (même forme que celui des maths, `"chapters": []` au début).
- **Niveau** ou **filière** : même principe dans `catalog.json`, puis les dossiers et `index.json` correspondants.

## 3 bis. Cadenas (données, pas de code)

> **Il n'y a plus de semestre dans le site** (décision du 9 décembre 2026). Un niveau
> affiche directement **tous ses chapitres**, dans l'ordre du `number`. Les anciennes
> adresses avec un semestre (`#/niveau/sm/1bac/s1`…) mènent toutes seules aux nouvelles.

- **Cadenas d'un niveau** : `"locked": true` sur le niveau dans `catalog.json` → cadenas +
  « Bientôt disponible », on ne peut pas l'ouvrir (même en tapant l'adresse). Pour ouvrir :
  **supprimez** `"locked": true` (ou mettez `false`). C'est tout.
- **Cadenas d'un chapitre** : `"locked": true` sur le chapitre dans son `index.json`.
  Le chapitre est listé avec un cadenas, ne s'ouvre pas, et **rien de son contenu n'est
  envoyé** (ni au site, ni à la recherche, ni au cache hors ligne).
- **Séries d'exercices** : `"series": { "locked": true }` sur le niveau (voir §3 ter).
- **Contrôle** : la page du niveau n'a plus de carte Contrôle ; `"controleLocked": true` ferme
  l'adresse de démonstration `#/controle/…`.
- **Semestre d'un chapitre** : `"semestre": "s1"` reste **obligatoire** dans `index.json`,
  mais c'est une simple information pour vous : le site ne s'en sert pas pour ranger les
  chapitres. Pour changer l'ordre affiché, changez le `"number"` du chapitre.
- Le **Contrôle** reste une démonstration (code `DEMO` affiché à l'écran). Jamais un vrai
  code dans le dépôt.

## 3 ter. Ajouter une série d'exercices

La page d'un niveau a trois choix : **Entraînement de cours**, **Séries d'exercices**,
**Devoir**. Les séries sont fermées (« Bientôt disponible ») tant que vous n'avez rien ajouté.

1. Mettez le PDF de l'énoncé (et, si vous voulez, celui de la correction) dans
   `courses/sm/1bac/maths/series/`. Attention : tout ce qui est là est **public**.
2. Dans `courses/catalog.json`, sur le niveau, remplacez `"series": { "locked": true }` par :

```json
"series": {
  "items": [
    {
      "id": "serie-1-ensembles",
      "chapter": "ensembles-applications",
      "title": { "fr": "Série 1 — Les ensembles", "en": "Series 1 — Sets" },
      "file": "sm/1bac/maths/series/serie-1-ensembles.pdf",
      "correction": "sm/1bac/maths/series/serie-1-ensembles-correction.pdf"
    }
  ]
}
```

- `chapter` = l'`id` du chapitre dans `index.json`. `correction` est facultatif : ne l'ajoutez
  que le jour où les élèves peuvent la voir (le dépôt est public, il n'y a pas de date ici).
- `"locked": true` (même avec des séries) referme la section ; une liste vide reste fermée.
- Vérifiez : `node tools/validate-courses.mjs`.

## 4. Le fichier d'une leçon

| Champ | Obligatoire | Contenu |
|---|---|---|
| `schema` | oui | toujours `"mcf-lesson/1"` |
| `id`, `filiere`, `niveau`, `matiere`, `chapter` | oui | doivent correspondre au chemin du fichier |
| `language` | oui | `fr` (ou `en`, `ar`) |
| `title` | oui | titre de la leçon |
| `summary`, `objectives`, `prerequisites`, `estimatedMinutes` | non | présentation |
| `review` | conseillé | `{"status": "draft"}` tant que vous n'avez pas relu ; `"approved"` après relecture |
| `paragraphs` | oui | la liste des § (voir ci-dessous) |

### Un paragraphe (§)

```json
{ "id": "definition", "number": 1, "title": "Définition",
  "blocks": [ … ], "exercises": [ … ] }
```

`number` = 1, 2, 3… dans l'ordre.

### Les blocs de cours

| `type` | Champs | Affichage |
|---|---|---|
| `text` | `text` | paragraphe normal |
| `box` | `variant`, `title`, `text` | encadré coloré. `variant` : `definition`, `theorem`, `property`, `method`, `example`, `remark`, `warning` |
| `list` | `items` (liste de textes) | liste à puces |
| `figure` | `svg`, `alt` | figure (agrandissable) |

**Écriture des textes** : maths entre `$…$` (dans la ligne) ou `$$…$$` (centré, défile si trop long). `**mot**` = gras. `\n` = retour à la ligne. Dans un fichier JSON, chaque `\` s'écrit `\\` (`$\\frac{1}{2}$`).

### Les exercices (QCM)

```json
{ "id": "definition-q1", "capacites": ["1bac.suites.c3"], "difficulty": "easy",
  "question": "Quelle est la raison de … ?",
  "options": [ {"id":"a","text":"…"}, {"id":"b","text":"…"}, {"id":"c","text":"…"},
               {"id":"d","text":"…"}, {"id":"e","text":"…"}, {"id":"f","text":"…"} ],
  "answer": "a",
  "hint": "Indice affiché à la demande, avant de répondre.",
  "correction": ["Étape 1…", "Étape 2…"],
  "misconceptions": { "b": "confondu … (complète « Tu as probablement… »)" },
  "verify": "summation(k, (k, 1, 100)) == 5050" }
```

- **Exactement 6 choix**, ids `a` à `f`, textes tous différents. Mettez la bonne réponse où vous voulez : l'ordre est mélangé à l'affichage.
- `capacites` (**obligatoire**) : les capacités attendues du programme officiel que le QCM vérifie, par leur code, par ex. `["1bac.suites.c3"]`. Les codes sont dans `sources-private/programme/tawjihat-sm-maths.json` (fichier privé, sur votre ordinateur seulement) (une capacité = `niveau.chapitre.cN`). Le code doit être du **même niveau** que la leçon et exister dans le programme, sinon le validateur refuse. On peut aussi mettre `capacites` au niveau de la leçon (facultatif) pour dire ce qu'elle couvre.
- Ne jamais poser une question sur un point marqué `horsProgramme` dans ce fichier.
- `difficulty` : `easy`, `medium`, `hard`.
- `hint` (indice) et `correction` (étapes détaillées) sont **obligatoires**.
- `misconceptions` (facultatif) : jamais sur la bonne réponse.
- `verify` (facultatif, conseillé) : une expression SymPy vraie si la bonne réponse est juste. Vérifiée par `python tools/verify_math.py`.

L'élève : choisit → peut demander l'**indice** → **Valider** → voit juste/faux, l'erreur type et la **correction détaillée**. Les QCM des cours ne comptent pas dans les notes.

## 4 bis. Chapitre d'entraînement (sans texte de cours)

Un chapitre peut être un **chapitre d'entraînement** : l'élève ne lit aucun cours, il s'entraîne directement.

- Dans `index.json`, ajoutez `"mode": "entrainement"` au chapitre. Chaque leçon du chapitre porte aussi `"mode": "entrainement"`.
- Une **leçon = une Partie** et un **paragraphe = une Sous-partie**.
- `blocks` est facultatif : s'il existe, il n'est **jamais affiché** (on peut y garder des notes pour l'auteur).
- Chaque Sous-partie commence par **au moins un QCM** (6 choix a–f, une seule bonne réponse, indice, correction détaillée). Le bouton « Passer » est ajouté automatiquement.
- `problems` (facultatif) : petits exercices de démonstration, affichés après les QCM :
  ```json
  { "id": "sp1-m1", "capacites": ["1bac.applications.c2"], "title": "Montrer qu'une application est injective",
    "statement": "Soit $f$ … Montrer que $f$ est injective.",
    "method": ["Soient $x, y \in E$.", "On suppose que $f(x)=f(y)$ …"],
    "correction": ["▶ Étape 1 : …"], "origin": "new", "review": { "status": "draft" } }
  ```
  L'élève voit l'énoncé, puis « Voir la méthode », puis « Voir la correction ».
- `origin` est **obligatoire** sur chaque QCM et chaque exercice d'un chapitre d'entraînement : `"new"` (écrit pour le site) ou `"prof"` (écrit par le professeur). Une question copiée d'un PDF est refusée : toutes les questions doivent être nouvelles.
- `misconceptions` : dans un chapitre d'entraînement, chaque erreur type est une **phrase complète** (affichée après « Erreur fréquente : »).
- **Brouillons et approbation** : les fichiers des Parties s'écrivent dans **`drafts/`** (jamais publié), avec `"review": { "status": "draft" }` sur chaque question. Le professeur approuve **question par question** (`tools/review.html` ou `node tools/publish-approved.mjs --approve <id>`), puis `node tools/publish-approved.mjs` génère `courses/` avec **les questions approuvées seulement**. Une sous-partie sans question approuvée affiche « Bientôt disponible ». Dans `drafts/`, chaque sous-partie a au moins un QCM ; dans `courses/`, toute question non approuvée est refusée par la CI. Guide complet : `docs/GUIDE_RELECTURE.md`.
- `"semestre": "s1"` est obligatoire sur un chapitre d'entraînement : c'est une information, le site ne l'utilise pas pour ranger les chapitres (voir §3 bis).
- `verify` (facultatif) : expression SymPy vraie pour la bonne réponse, vérifiée par `python tools/verify_math.py` (variables `x`, `y`, `n`, `k`).

## 5. Fiche résumé d'un chapitre (facultatif)

`courses/…/<chapitre>/fiche.json`, et `"fiche": "<chapitre>/fiche.json"` dans le chapitre de `index.json` :

```json
{ "schema": "mcf-fiche/1", "filiere": "sm", "niveau": "1bac", "matiere": "maths", "chapter": "suites",
  "title": "Suites — l'essentiel",
  "sections": [ { "title": "Suites arithmétiques", "items": ["$u_n=u_0+nr$", "…"] } ] }
```

## 6. Vérifier avant de publier

```powershell
node tools/validate-courses.mjs
```

```powershell
node tools/validate-courses.mjs chemin\vers\ma-lecon.json
```

```powershell
python tools/verify_math.py
```

Ces vérifications tournent aussi automatiquement sur GitHub : un fichier faux **bloque la mise en ligne** (le site actuel reste en ligne).

## 7. Sujets type bac (vos sujets originaux)

**Décision (29/11/2026)** : le site publie **vos propres sujets**, rédigés dans le style du bac. Les sujets officiels du ministère **ne sont pas publiés** (droits d'auteur). Le site affiche toujours la mention « ce ne sont pas des sujets officiels ».

### Ajouter un sujet

1. Copiez `templates/sujet-template.json` vers `courses/examens/<année>/<id>.json` (ex. `courses/examens/2026/type-bac-2026-02.json`).
2. Remplissez : `title`, `durationMinutes`, `instructions`, puis les `exercises`. Chaque exercice : `title`, `points`, un `statement` (blocs de cours : `text`, `box`, `list`, `figure`) et des `questions` **au même format que les QCM des leçons** (6 choix, `hint`, `correction`, `misconceptions`, `verify`).
3. Ajoutez l'entrée dans `courses/examens/catalog.json` :
   ```json
   { "id": "type-bac-2026-02", "filiere": "sm", "niveau": "2bac", "matiere": "maths",
     "year": 2026, "session": "entrainement", "title": "Sujet type bac n°2",
     "source": { "name": "Sujet original du professeur" },
     "license": { "status": "own-work", "note": "Sujet original, pas un sujet officiel." },
     "published": true, "file": "2026/type-bac-2026-02.json" }
   ```
4. Vérifiez : `node tools/validate-courses.mjs` puis `python tools/verify_math.py`.
5. Après relecture, passez `review.status` à `approved` (sinon la mention « en relecture » s'affiche).

L'élève voit le sujet dans **Cours → Sujets type bac** : énoncé, QCM avec indice et correction détaillée, score sur son appareil et un chrono facultatif (pour s'entraîner, rien n'est noté).

### Garde-fou droits d'auteur

Une entrée n'est affichée que si `"published": true` **et** si `license.status` vaut `own-work` (votre sujet), `permission` ou `public-domain`. Avec `"unknown"`, le validateur **refuse** la publication. Ne mettez jamais un sujet officiel en `own-work`.

## 8. Consigne à donner à votre agent externe

*(Pour un sujet type bac : même consigne, mais format **mcf-sujet/1**, modèle `templates/sujet-template.json`, exemple `courses/examens/2026/type-bac-2026-01-demo.json`, avec des exercices = énoncé + QCM.)*

> Génère une leçon de mathématiques au format JSON **mcf-lesson/1** (schéma : `courses/schema/lesson.schema.json`, exemple : `courses/sm/1bac/maths/suites/suites-arithmetiques.json`).
> Niveau : **[1BAC SM / 2BAC SM]**, chapitre : **[id]**, leçon : **[id]**, langue : français.
> Chaque paragraphe : blocs de cours (`text`, `box`, `list`), puis 2 à 4 QCM.
> Chaque QCM : `capacites` (codes de `sources-private/programme/tawjihat-sm-maths.json`, même niveau, rien de hors programme), exactement 6 choix (`a`–`f`), une seule bonne réponse, `difficulty`, `hint`, `correction` en étapes, `misconceptions` pour les mauvais choix typiques, et `verify` (expression SymPy) quand c'est possible.
> Maths en LaTeX entre `$…$`, antislash doublé dans le JSON. Mets `"review": {"status": "draft"}`.
> Réponds uniquement avec le JSON.

Une leçon générée par IA reste un **brouillon** : elle s'affiche avec la mention « en relecture » tant que `review.status` n'est pas `approved`. Relisez, puis passez-la à `approved`.
