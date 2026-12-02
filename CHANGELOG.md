# Changelog

Toutes les modifications notables du projet. Format : date — résumé.

## 2026-12-02
- **Dossier privé `sources-private/`** (`orientations/`, `cours/`, `programme/`) : ignoré par git ; `tools/check-repo-safety.sh` fait échouer la CI si un fichier de ce dossier est suivi par git. Le fichier des capacités (traduction des orientations officielles) y vit et n'est jamais publié : en CI, le validateur vérifie seulement la forme et le niveau des codes ; la vérification complète (le code existe dans le programme) se fait sur l'ordinateur du professeur.
- **Capacités sur chaque QCM** : champ `capacites` (codes du programme officiel, ex. `2bac.integrale.c3`). Obligatoire pour les QCM des leçons et des sujets type bac (validateur + schéma JSON) ; conseillé pour l'import des questions de contrôle (colonne CSV `capacites`, séparateur `|`, avertissement `no_capacites` si absent) et la banque d'entraînement. Le validateur refuse un code inconnu, mal écrit ou d'un autre niveau. Nouveau module `src/lib/programme.js`, migration `0004_capacites.sql` (colonnes `capacites` sur `questions` et `practice_items`, copiées à l'approbation d'un brouillon). Leçon, sujet, modèles et banque de démo étiquetés. 112 tests OK.
- Ajout de `sources-private/programme/tawjihat-sm-maths.json` : programme officiel, capacités attendues (144, avec ids) et orientations pédagogiques de maths 1BAC et 2BAC SM, traduits en français depuis le document du ministère. Base obligatoire de tout cours, QCM et contrôle (règle ajoutée dans `CLAUDE.md`).

## Where we stopped (2026-11-29)

**Done** (works locally on DEMO data, phone + computer, light + dark, FR + EN):
- Site statique sans build (HTML + modules ES), déployé par GitHub Actions sur GitHub Pages (`/math-fahchouch/`).
- Design system + guide de style (`/styleguide/`), KaTeX, figures SVG avec zoom, taille du texte +/−.
- i18n : français par défaut, anglais, prêt pour l'arabe (RTL).
- Logique pure testée (note /20, pénalité, mélange, minuteur, sortie d'onglet, maîtrise, rescoring, CSV, file hors-ligne, stats, import).
- Écrans : accueil, entraînement libre (public), connexion classe, consigne, contrôle, résultat + corrections, espace élève, entraînement personnalisé, tableau de bord professeur (accueil, résultats, contrôles, révision/rescoring, maîtrise, import & révision des questions).
- PWA (installable, hors-ligne), modèle d'import CSV/JSON + guide.
- Fichiers Supabase écrits (migrations, RLS, fonctions, tests) + guide d'installation.
- **Section Cours** : Filière → Niveau → Matière → Chapitre → Leçon → § → QCM, uniquement en fichiers JSON (`courses/`), schéma + modèle + validateur + guide `docs/GUIDE_COURS.md` ; écrans cours / leçon / fiche / recherche / favoris / examens nationaux ; progression « compris / pas compris » sur l'appareil ; hors ligne après la première visite. 1 leçon démo inventée (1BAC SM), 2BAC SM vide.

**Mocked** (DEMO only, `src/api/mock.js`, loud red banner, never shipped once `SUPABASE_URL` exists):
- Toutes les données de classe : élèves fictifs, contrôles, tentatives, notes, signalements, file de révision.
- Le « serveur » tourne dans le navigateur avec les mêmes règles que le SQL.

**Waiting for Supabase** (needs the teacher's project — see `docs/SUPABASE_SETUP.md`):
1. Créer le projet, exécuter `0001` → `0002` → `0003`, puis `supabase/tests/rls_isolation_test.sql` (doit afficher `ALL RLS TESTS PASSED`). *Le SQL n'a encore jamais été exécuté : des corrections de syntaxe peuvent être nécessaires au premier lancement.*
2. Activer les connexions anonymes, créer le compte professeur, l'ajouter à `teachers`.
3. Écrire `src/api/supabase.js` (même contrat que le mock, appels RPC), puis ajouter les variables `SUPABASE_URL` / `SUPABASE_ANON_KEY` sur GitHub.
4. Activer le workflow keep-alive.
5. Cours : ajouter les vraies leçons (agent externe → `node tools/validate-courses.mjs` → relecture → `review.status: approved`). Sujets type bac : rédiger les vrais sujets (modèle `templates/sujet-template.json`), puis `review.status: approved`. Aucun sujet officiel du ministère.
6. Reste du SPEC non commencé : constructeur de contrôles (formulaire), gestion des classes dans le tableau de bord, promotion d'une question vers la banque publique, classement (désactivé par défaut).

## [Unreleased]

### 2026-12-02
- Projet déplacé dans Google Drive (`G:\My Drive\APP PC\math-fahchouch`). La base git reste sur le disque local (`C:\Users\PC\.git-repos\`) car Google Drive abîme les dossiers `.git` ; le dossier Drive contient un petit fichier `.git` qui pointe vers elle.
- **Accueil** : carte du professeur (nom, rôle, e-mail, anneau animé), symboles mathématiques flottants, boutons « Voir les cours » / « Ressources », 4 entrées, section « Nouveautés ».
- **Ressources** : PDF et devoirs maison (`resources/catalog.json`, fichier dans le site ou lien Google Drive), filtres niveau/type, date de remise, correction verrouillée jusqu'à sa date, badge « Nouveau ». Validation (dans `node tools/validate-courses.mjs`), tests, guide `docs/GUIDE_RESSOURCES.md`. Démo : 1 fiche + 1 devoir avec correction.
- `tools/serve.py` : requêtes en parallèle (rapide même depuis Drive) et nom du site injecté en local.

### 2026-11-29
- **Sujets type bac** (décision du professeur : ses propres sujets, pas les sujets officiels). Format `mcf-sujet/1` (exercices = énoncé + QCM au format des leçons), modèle `templates/sujet-template.json`, validation (structure + garde-fou licence) et vérification SymPy, page « Sujets type bac » + page d'un sujet (mention « pas un sujet officiel », QCM avec indice et correction, score sur l'appareil, chrono facultatif, hors ligne). Sujet démo inventé n°1 (2BAC SM, 2 exercices, 7 QCM). Section 6e ajoutée au SPEC, règle ajoutée à CLAUDE.md.
- **B0** Nom du site uniquement dans `src/config/settings.js` (`SETTINGS.site`) ; injecté au déploiement dans `index.html`, le manifest et le guide de style.
- **B8** Examens nationaux : structure seulement (`courses/examens/catalog.json` vide, écran « En préparation »). Garde-fou droits d'auteur : le validateur refuse de publier un sujet sans `license.status` clair (`permission`, `own-work`, `public-domain`). Aucun sujet du ministère publié.
- **B7** Recherche dans tous les cours (sur l'appareil, sans accents ni commandes LaTeX, fonctionne hors ligne), icône loupe dans l'en-tête ; favoris ☆ sur les leçons et les paragraphes (sur l'appareil), liste « Mes favoris » ; liens directs vers un paragraphe.
- **B6** Fiches résumé par chapitre (`fiche.json`, schéma `mcf-fiche/1`, validées) : page imprimable / PDF, lien depuis la liste des chapitres et les leçons, disponibles hors ligne. Fiche démo pour « Suites numériques ».
- **B5** « Compris / Pas compris » sous chaque § (sur l'appareil) ; barre de progression de la leçon, ✓ / ? dans le sommaire, % compris par leçon dans la liste des chapitres ; carte « Mes cours » sur l'accueil (progression, Continuer, À revoir).
- **B3–B4** Écrans Cours : accueil des cours (filière → niveau → matière), page matière (chapitres → leçons), page leçon (sommaire des §, blocs colorés, QCM : indice → valider → correction détaillée + erreur type, résultat gardé sur l'appareil), entrée « Cours » sur l'accueil. Hors ligne : tous les fichiers de l'appli et des cours sont mis en cache à la première visite (testé serveur coupé). Les contrôles restent en ligne uniquement. L'appli reste utilisable si la couche de données ne démarre pas.
- **B1–B2** Section Cours — données : `courses/catalog.json` (Filière → Niveau → Matière), `index.json` par matière (chapitres → leçons), une leçon = un JSON `mcf-lesson/1` (§ → blocs KaTeX + QCM à 6 choix, difficulté, indice, correction détaillée). Schéma JSON pour l'agent, modèle, validateur (`node tools/validate-courses.mjs`, aussi avant chaque déploiement), guide `docs/GUIDE_COURS.md`, leçon démo inventée (1BAC SM, suites arithmétiques, 3 §, 6 QCM vérifiés par SymPy). Maths 1BAC SM et 2BAC SM au catalogue.
- **A1** Revue navigateur : entraînement, entraînement libre, tableau de bord, file d'import. Corrigé : la fenêtre « Modifier » propose toujours 6 choix ; les onglets professeur ne débordent plus sur téléphone.
- **A2** Migrations SQL Supabase (écrites, non exécutées) : 17 tables, RLS partout, fonctions serveur (notation, minuteur, règles, rescoring, file de révision), `cfg()` = valeurs réglables synchronisées avec `settings.js` (test automatique).
- **A3** Tests d'isolation RLS en SQL + `docs/SUPABASE_SETUP.md`.

### 2026-11-28 — session téléphone, sans Supabase
- Squelette, `.gitignore`, workflows (déploiement ; keep-alive désactivé), garde-fous secrets.
- Design system, composants, guide de style ; i18n FR/EN RTL-ready.
- Logique pure + tests (Node et navigateur) ; `src/config/settings.js` = toutes les valeurs réglables.
- Contenu démo inventé : contrôle de 8 questions (mini-banques 3/4/5, figure SVG), banque publique de 13 questions ; vérification SymPy (`tools/verify_math.py`).
- Couche de données (contrat + mock + emplacement Supabase) et tous les écrans.
- File d'import & révision des questions (SPEC §7) : rapport de vérification, aperçu élève, approuver / modifier / rejeter.
- PWA (manifest, service worker, icônes), modèle d'import + guide, serveur local sans cache (`tools/serve.py`).
- Corrections après tests sur téléphone (bandeau démo, barre du contrôle, grille flottante, couleurs des corrections, etc.).
- Dépôt renommé `math-fahchouch`.
