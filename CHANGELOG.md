# Changelog

Toutes les modifications notables du projet. Format : date — résumé.

## 2026-12-02
- **Dossier privé `sources-private/`** (`orientations/`, `cours/`, `programme/`) : ignoré par git ; `tools/check-repo-safety.sh` fait échouer la CI si un fichier de ce dossier est suivi par git. Le fichier des capacités (traduction des orientations officielles) y vit et n'est jamais publié : en CI, le validateur vérifie seulement la forme et le niveau des codes ; la vérification complète (le code existe dans le programme) se fait sur l'ordinateur du professeur.
- **Capacités sur chaque QCM** : champ `capacites` (codes du programme officiel, ex. `2bac.integrale.c3`). Obligatoire pour les QCM des leçons et des sujets type bac (validateur + schéma JSON) ; conseillé pour l'import des questions de contrôle (colonne CSV `capacites`, séparateur `|`, avertissement `no_capacites` si absent) et la banque d'entraînement. Le validateur refuse un code inconnu, mal écrit ou d'un autre niveau. Nouveau module `src/lib/programme.js`, migration `0004_capacites.sql` (colonnes `capacites` sur `questions` et `practice_items`, copiées à l'approbation d'un brouillon). Leçon, sujet, modèles et banque de démo étiquetés. 112 tests OK.
- Ajout de `sources-private/programme/tawjihat-sm-maths.json` : programme officiel, capacités attendues (144, avec ids) et orientations pédagogiques de maths 1BAC et 2BAC SM, traduits en français depuis le document du ministère. Base obligatoire de tout cours, QCM et contrôle (règle ajoutée dans `CLAUDE.md`).

## Where we stopped (2026-12-02, fin de la phase A)

**En ligne** (https://soufiane-fahchouch-math.github.io/math-fahchouch/) :
- Accueil : barre du professeur (une ligne) + niveaux + pied de page. « 2ème Bac SM » verrouillé (cadenas, « Bientôt disponible »).
- 1ère Bac SM → Semestre 1 (ouvert) / Semestre 2 (verrouillé) → Entraînement (ouvert) / Contrôle 🔒 (démo, code `DEMO`).
- Entraînement → « Ensembles et applications » → **Partie 1 seulement** : ses 4 sous-parties affichent « Bientôt disponible » tant que le professeur n'a approuvé aucune question.
- Moteur d'entraînement prêt : QCM 6 choix, Passer, indice, correction, erreur fréquente, exercices de méthode (méthode → correction), progression sur l'appareil (✓, dernier score, Reprendre, Refaire), « Signaler une erreur » par e-mail.
- Espace professeur / classe fermé (« Bientôt disponible », aucun lien). Ressources verrouillé (`"locked": true` dans `resources/catalog.json`) ; les éléments `demo: true` sont toujours cachés.

**À relire par le professeur (dans cet ordre)** — page locale `tools/review.html` (voir `docs/GUIDE_RELECTURE.md`) :
1. Partie 1, sous-partie 1 « Extension, compréhension, P(E) » : `p1-1-q1` … (style des corrections et des erreurs fréquentes).
2. Les 2 exercices de méthode de la Partie 1 (rédaction « Soit x ∈ A … »).
3. Le reste de la Partie 1 (17 QCM + 2 exercices au total).
4. Points à vérifier dans ses sources : PDF Ensembles p.19 (la figure montre 1 segment, le texte en annonce 5) ; différence symétrique laissée de côté ; annotations manuscrites pp.7–9 traitées comme des notes ; Tawjihat : Ensembles et Applications sont 2 chapitres (réunis ici comme demandé) ; égalité / restriction / prolongement sans capacité dédiée (QCM rattachés à `1bac.logique.c1`).

**Ensuite (phase B, quand le professeur dit « continue »)** :
- Parties 2 à 4 (brouillons déjà écrits dans `drafts/`, pas dans le site : `drafts/sm/1bac/maths/index-phase-b.json`) et Devoirs (moteur prêt, données dans `drafts/legacy/devoirs-phase-b.json`).
- Puis les autres chapitres du Semestre 1, selon les Tawjihat.
- Plus tard : Supabase (contrôles réels, espace professeur avec un seul compte autorisé + RLS + MFA). Rappel : le plan gratuit n'a pas de sauvegarde automatique (export Excel après chaque contrôle).

**Toujours en attente de Supabase** (voir `docs/SUPABASE_SETUP.md`) : créer le projet, exécuter les migrations et `supabase/tests/rls_isolation_test.sql`, écrire `src/api/supabase.js`, variables `SUPABASE_URL` / `SUPABASE_ANON_KEY`, keep-alive. Le SQL n'a encore jamais été exécuté.

## [Unreleased]

### 2026-12-03 — aperçu local des brouillons
- `python tools/serve.py --drafts` → http://localhost:8090/ : le vrai site avec TOUTES les questions (Parties 1 à 4), badge « brouillon » + identifiant sur chaque question, bandeau « MODE BROUILLONS ». Lecture seule, aucune approbation, refusé dans la CI. Code : `tools/draft_preview.py`, `tools/draft-preview/` (jamais déployés).
- Impossible à publier par erreur : `tools/check-no-draft-preview.sh` (lancé par `build-site.sh` et par la CI), `tests/test_draft_preview.py` (Python, en CI), `tests/draft-preview.node.test.js`.

### 2026-12-02 — Contrôle verrouillé
- `"controleLocked": true` sur un semestre (`courses/catalog.json`) : la carte Contrôle devient grisée avec cadenas et « Bientôt disponible », non cliquable ; l'adresse directe `#/controle/…` affiche aussi « Bientôt disponible ». Activé pour le Semestre 1 de 1ère Bac SM (et 2ème Bac SM). Retirer la ligne pour rouvrir la démo (code `DEMO`). Service worker `mcf-v13`.

### 2026-12-02 — Partie 2 (Applications) : audit et améliorations des brouillons
- La Partie 2 était déjà écrite (`drafts/`, jamais publiée). Audit : style de la Partie 1, 6 choix, indice, correction, `verify` SymPy. Tout reste `draft` (0 question approuvée).
- +2 QCM : `p2-2-q5` (f(A∩B) ≠ f(A)∩f(B), exemple x²), `p2-3-q5` (image réciproque quand B contient des valeurs négatives). Partie 2 : 14 QCM + 2 exercices de méthode.
- +14 notes d'erreur fréquente sur des options fausses qui n'en avaient pas ; `p2-1-q1` a maintenant une vérification SymPy (domaine de définition).
- `tools/verify_math.py` : `continuous_domain` disponible dans les expressions `verify`.
- Parties 3, 4 et Devoirs : pas touchés.

### 2026-12-02 — phase A : navigation, cadenas, approbation question par question
- **Navigation** : Accueil (niveaux) → Niveau (semestres) → Semestre (Entraînement / Contrôle démo) → chapitres du semestre → chapitre → Partie / Sous-partie. Nouveaux écrans `semestre.js`, `soon.js` ; routes `/niveau/:f/:n/:s`, `/niveau/:f/:n/:s/entrainement`, `/controle/:f/:n/:s`.
- **Cadenas en données** : `"locked": true` sur un niveau ou un semestre (`courses/catalog.json`) ; `"semestre"` sur chaque chapitre d'entraînement (`index.json`). Validateur, tests, guide `GUIDE_COURS.md` §3 bis.
- **Un brouillon n'est jamais publié** : questions dans `drafts/` (jamais déployé), approbation une par une (`tools/review.html` + `tools/serve.py`, ou `node tools/publish-approved.mjs --approve <id>`), empreinte par question (modifiée → à relire), `courses/` régénéré avec les questions approuvées seulement. CI : validateur, `publish-approved.mjs --check`, garde dans `build-site.sh`. Les écrans élèves filtrent aussi les non-approuvées. Guide `docs/GUIDE_RELECTURE.md`.
- Ancien contenu brouillon retiré du site vers `drafts/legacy/` (leçon démo Suites, sujet type bac démo, devoirs démo).
- **Phase A** : seule la Partie 1 (Ensembles) est dans le site ; Parties 2–4 et Devoirs attendent la phase B.
- **Accueil** : seulement barre du professeur + niveaux + pied de page (« Nouveautés », hero, liens et carte de progression retirés). Pied de page : nom · Ressources · Signaler une erreur.
- **E-mail** : `soufiane.fahchouch.1@gmail.com` (une seule valeur dans `settings.js`), utilisé par la barre, le pied de page et « Signaler une erreur » (lien sur chaque question).
- **Ressources verrouillé** : `"locked": true` dans `resources/catalog.json` (cadenas + « Bientôt disponible » partout, adresse directe → « Bientôt disponible ») ; les éléments `demo: true` ne sont jamais montrés aux élèves et leurs fichiers ne sont pas déployés.
- **Espace professeur / classe fermé** : routes → « Bientôt disponible », aucun lien ; SPEC : futur espace = Supabase Auth un seul compte + RLS + MFA.
- Correctif : `devoirs/` n'était pas copié par `build-site.sh` (ajouté).
- Tests : 153 OK. Service worker `mcf-v12`.

### 2026-12-02 — entraînement « Ensembles et applications » (avant les décisions de phase A)
- Mode `entrainement` (schéma, validateur, guide), moteur d'entraînement, progression sur l'appareil, devoirs, bandeau démo compact, barre du professeur, garde des corrections (fichier de correction interdit avant sa date), « Ecole Mabchour » retiré.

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
