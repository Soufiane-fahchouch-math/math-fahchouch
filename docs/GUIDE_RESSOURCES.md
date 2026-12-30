# Guide : ajouter des PDF et des devoirs maison

Page du site : **Ressources** (`#/ressources`), lien dans le pied de page. (L'accueil n'affiche plus de « Nouveautés ».)

**Page fermée pour l'instant** : `"locked": true` en haut de `resources/catalog.json`. Partout où la page est citée, on voit un cadenas et « Bientôt disponible », sans pouvoir cliquer ; l'adresse `#/ressources` affiche « Bientôt disponible ». **Pour ouvrir la page : supprimez la ligne `"locked": true,`** (ou mettez `false`).

**Éléments de démonstration** : une entrée avec `"demo": true` n'est **jamais** montrée aux élèves, et son fichier n'est pas mis en ligne.

Tout se règle dans **un seul fichier** : `resources/catalog.json` — une entrée par document.

> ⚠️ Le site est **public** : tout ce que vous mettez ici est visible par tout le monde. **Jamais de sujets ni de corrections de contrôles.**

---

## Méthode 1 (la plus simple) : un lien Google Drive

1. Mettez le PDF dans votre Google Drive.
2. Clic droit → **Partager** → « Accès général » : **Tous les utilisateurs disposant du lien** → **Copier le lien**.
3. Ajoutez une entrée dans `resources/catalog.json` avec `"url"` :

```json
{
  "id": "serie-2-limites",
  "type": "pdf",
  "niveau": "2bac",
  "title": "Série n°2 — Limites",
  "description": "15 exercices corrigés.",
  "date": "2026-12-05",
  "url": "https://drive.google.com/file/d/…/view?usp=sharing"
}
```

Avantage : pas de limite de taille, vous pouvez remplacer le fichier dans Drive sans toucher au site.

## Méthode 2 : le PDF dans le site

1. Copiez le PDF dans `resources/files/<niveau>/` (ex. `resources/files/1bac/serie-2-limites.pdf`).
   **Nom de fichier sans espaces ni accents** (tirets à la place).
2. Ajoutez l'entrée avec `"file": "files/1bac/serie-2-limites.pdf"` (au lieu de `"url"`).
3. Gardez les fichiers légers (moins de 20 Mo ; au-delà, utilisez un lien Drive).

Avantage : le document marche aussi **hors ligne** une fois ouvert.

## La carte « Devoir » de la page du niveau

Dès qu'un niveau a un devoir maison (`"type": "devoir"`, sans `"demo"`), la page du niveau
(ex. 1ère Bac SM) montre une carte « Devoir » à la place de « Contrôle ». Elle propose deux choix :
**Devoir maison** (les sujets en PDF, sans date affichée) et **Devoir surveillé**
(les sujets en PDF, sans correction : `"type": "devoir-surveille"`, sans `dueDate`). Cela marche même si la page Ressources est verrouillée.

## Un devoir maison

Même chose, avec `"type": "devoir"`, une **date de remise** et, si vous voulez, une **correction** qui s'affiche à partir d'une date :

```json
{
  "id": "devoir-2-limites",
  "type": "devoir",
  "niveau": "2bac",
  "title": "Devoir maison n°2 — Limites",
  "description": "À rendre en classe.",
  "date": "2026-12-05",
  "dueDate": "2026-12-15",
  "url": "https://drive.google.com/file/d/…(sujet)…/view",
  "correction": {
    "availableFrom": "2026-12-16",
    "url": "https://drive.google.com/file/d/…(correction)…/view"
  }
}
```

- Avant `dueDate`, l'élève voit « À rendre le … (encore N j) ».
- Le bouton **Correction** reste verrouillé jusqu'à `availableFrom` (qui doit être **après** `dueDate`).
- 🔒 **Important** : le verrou n'est qu'un affichage. Un fichier déjà en ligne peut être trouvé par un élève curieux. Donc :
  ajoutez la correction **seulement le jour venu**, ou mettez un lien Drive et ne le **partagez** qu'à partir de cette date.
- ✅ **Garde-fou automatique** : si le fichier de correction (`file`) est dans le dépôt **avant** `availableFrom`, la vérification échoue et le site n'est pas mis en ligne. Vous pouvez donc écrire l'entrée `correction` à l'avance (avec le chemin du fichier), et ajouter le PDF seulement le jour venu. Après la date, s'il manque encore, un simple rappel s'affiche.

## Les champs

| Champ | Obligatoire | Contenu |
|---|---|---|
| `id` | oui | code unique : minuscules, chiffres, tirets (`devoir-2-limites`) |
| `type` | oui | `pdf` (document), `devoir` (devoir maison), `devoir-surveille` (sujet seul, jamais de correction), `lien` (vidéo, dossier Drive…) |
| `niveau` | oui | `tc`, `1bac`, `2bac`… |
| `title` | oui | titre affiché |
| `description` | non | une phrase |
| `date` | oui | date d'ajout `AAAA-MM-JJ` (badge « Nouveau » pendant 7 jours) |
| `file` **ou** `url` | oui (un seul) | `files/…/nom.pdf` ou un lien `https://…` |
| `dueDate` | devoir | date de remise `AAAA-MM-JJ` |
| `correction` | non | `{ "availableFrom": "AAAA-MM-JJ", "file" ou "url" }` |
| `chapter`, `filiere`, `matiere` | non | pour plus tard (classement) |
| `demo` | non | `true` = exemple de démonstration : badge « démo » |

## Vérifier puis publier

```powershell
node tools/validate-courses.mjs
```

Il vérifie aussi `resources/catalog.json` : date mal écrite, fichier PDF introuvable, correction avant la date de remise… Une erreur **bloque la mise en ligne** (le site actuel reste en ligne).

Pour publier : demandez simplement à Claude « ajoute ce PDF / ce devoir » (il fait le fichier, vérifie et pousse), ou sur GitHub : dépôt → dossier → **Add file → Upload files**, puis modifiez `catalog.json` avec le crayon ✏️.

## Préparer un devoir (`devoirs/catalog.json`)

Petite liste, sans aucune question de contrôle ni correction : elle **pointe** vers l'entraînement déjà public.

**Préparer le devoir** (test mélangé, sans minuteur ni note) :
```json
{ "id": "devoir-2-ensembles", "type": "devoir", "filiere": "sm", "niveau": "1bac", "matiere": "maths",
  "title": "Devoir surveillé n°2 — Ensembles et applications", "date": "2027-01-12",
  "chapters": ["ensembles-applications"], "count": 12 }
```
`chapters` = ids des chapitres d'entraînement ; `count` = nombre de questions tirées au hasard (1 à 60).

**Préparer le devoir maison** (questions préliminaires + lien vers les Ressources) :
```json
{ "id": "dm-2-applications", "type": "devoir-maison", "filiere": "sm", "niveau": "1bac", "matiere": "maths",
  "title": "Devoir maison n°2", "date": "2027-01-20",
  "preliminary": ["ensembles-applications/partie-3-injection-surjection-bijection#p3-bijective"],
  "resource": "dm-2-applications" }
```
`preliminary` = sous-parties sous la forme `chapitre/partie#sous-partie` ; `resource` (facultatif) = id du devoir dans `resources/catalog.json`.
`node tools/validate-courses.mjs` vérifie que chaque chapitre, sous-partie et ressource existe.
