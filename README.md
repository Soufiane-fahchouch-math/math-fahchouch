# Math Contrôle · Fahchouch

Plateforme gratuite de **contrôles QCM chronométrés** et d'**entraînement en mathématiques** pour le lycée.
Les élèves passent le contrôle sur téléphone ou ordinateur, voient leur note /20, puis s'entraînent sur les compétences ratées.
Un **espace public d'entraînement libre** (sans compte) est aussi disponible.

- Hébergement : **GitHub Pages** (dépôt public `math-fahchouch`, adresse `https://<compte>.github.io/math-fahchouch/`).
- Données : **Supabase** (plan gratuit) — *pas encore branché : le site tourne pour l'instant sur des **données de démo***.
- Brief complet : [`SPEC.md`](SPEC.md) · règles de travail : [`CLAUDE.md`](CLAUDE.md) · historique : [`CHANGELOG.md`](CHANGELOG.md).

## Pourquoi cette technique (sans « build »)

1. Le site est en **HTML + CSS + JavaScript moderne (modules ES)**, sans outil de compilation : ce qui est dans le dépôt est exactement ce qui est publié.
2. GitHub Pages sert ces fichiers tels quels : **gratuit**, rien à installer, aucun service payant.
3. Moins d'outils = moins de pannes dans 5 ans ; chaque écran est un fichier lisible dans `src/screens/`.
4. Les maths sont affichées avec **KaTeX** (chargé depuis un CDN, mis en cache pour le hors-ligne).
5. Les tests utilisent le testeur intégré de Node (aucune dépendance) et une page de test dans le navigateur.

## Lancer le site sur l'ordinateur

Il faut seulement Python (ou n'importe quel petit serveur web) :

```powershell
python tools/serve.py
```

Puis ouvrir `http://localhost:8080/`. Pages utiles :

| Adresse | Contenu |
|---|---|
| `/#/` | Accueil (Entraînement libre / Espace classe) |
| `/#/courses` | Cours (leçons, QCM, fiches, recherche) — guide : [`docs/GUIDE_COURS.md`](docs/GUIDE_COURS.md) |
| `/#/ressources` | Ressources : PDF et devoirs maison — guide : [`docs/GUIDE_RESSOURCES.md`](docs/GUIDE_RESSOURCES.md) |
| `/#/class` | Connexion élève — code de classe démo : **DEMO-1BAC** |
| `/#/teacher` | Tableau de bord professeur (démo : n'importe quel e-mail + mot de passe) |
| `/styleguide/` | Guide de style (tous les composants, clair et sombre) |
| `/tests/` | Tests unitaires dans le navigateur |

## Tests

- Navigateur : ouvrir `/tests/`.
- Node (si installé) : `node tests/run.mjs`.
- Vérification des maths du contenu démo/public/cours : `python tools/verify_math.py` (nécessite `sympy`).
- Vérification des cours : `node tools/validate-courses.mjs`.

Ils tournent aussi automatiquement sur GitHub avant chaque mise en ligne.

## Mettre en ligne (GitHub Pages)

1. Pousser le dépôt sur GitHub (`math-fahchouch`, public).
2. *Settings → Pages → Source : **GitHub Actions***.
3. Chaque `push` sur `main` lance les tests puis publie le site (`.github/workflows/deploy.yml`).
4. Plus tard (après Supabase) : ajouter les **variables** `SUPABASE_URL` et `SUPABASE_ANON_KEY`
   (*Settings → Secrets and variables → Actions → Variables*). Voir [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md).

## Règles de sécurité (dépôt PUBLIC)

- **Jamais** dans le dépôt : vraies questions de contrôle, réponses, données d'élèves, clé `service_role`, mot de passe de la base, fichier `.env`.
- Seuls autorisés : la **banque publique d'entraînement** (`practice-bank/`) et le **contenu démo inventé** (`demo/`).
- Les vrais contrôles vivent uniquement dans Supabase ; la correction se fait côté serveur.
- ⚠️ Le plan gratuit Supabase n'a **pas de sauvegarde automatique** : exporter les résultats (Excel/CSV) après chaque contrôle.

## Organisation du code

```
index.html            page unique de l'application
config.js             configuration publique (réécrite au déploiement)
src/config/settings.js  TOUTES les valeurs réglables (pénalité, retard, grâce, seuils…)
src/i18n/locales/     textes FR / EN (ajouter une langue = ajouter un fichier)
src/lib/              logique pure testée (note, mélange, minuteur, règles…)
src/api/              accès aux données : mock (démo) aujourd'hui, Supabase demain
src/ui/               composants (boutons, cartes, maths, icônes…)
src/screens/          un fichier par écran
src/styles/           design (couleurs, espacements, composants)
practice-bank/        banque PUBLIQUE d'entraînement (JSON)
resources/            RESSOURCES : catalog.json + PDF (fiches, devoirs maison)
courses/              COURS (JSON) : catalogue, chapitres, leçons, fiches, examens nationaux
demo/                 contrôle de DÉMO inventé (jamais de vraies questions)
templates/ docs/      modèle d'import de questions + guides
supabase/             migrations SQL + tests RLS (pas encore exécutés)
tests/                tests unitaires
```
