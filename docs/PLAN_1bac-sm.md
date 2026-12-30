# Plan : terminer le contenu 1ère Bac Sciences Mathématiques

Commencé le 2026-12-30. À lire en premier par toute session qui continue ce travail.

## État

- [x] Étape 0 : inventaire, ordre officiel, copie privée des sources.
- [ ] Étape 1 : chapitres manquants, un par un (voir le tableau). **3 sur 12 sont faits** (voir le tableau). Prochain : Calcul trigonométrique (Ch08).

**Consignes du professeur (2026-12-30).** Travailler seul, un chapitre à la fois, sans poser de questions. Pour cette tâche seulement, l'assistant peut approuver, committer et pousser un chapitre lui-même, mais uniquement quand tous les contrôles passent. Son message est arrivé coupé (fin de l'étape 1, parties CHECKS et DRIVE absentes) ; il a répondu « kamal mn 3andk » (complète de ton côté). Lecture retenue, qui lui a été dite :

- CHECKS : les contrôles écrits plus bas, tous obligatoires.
- DRIVE : rien n'est modifié dans ses cours ; les erreurs trouvées sont notées ici.

## Ordre officiel

Source : note ministérielle 126, « التوزيع الدوري لبرنامج الرياضيات بشعبة العلوم الرياضية، السنة الأولى » (pages 5 à 7 du PDF, trouvé dans le dossier 1 bac SM du Drive). Elle fixe les semaines, les devoirs maison et les devoirs surveillés.

| N° | Chapitre | Semestre | Semaines | Cours (Drive) | Version | Sur le site |
|---|---|---|---|---|---|---|
| 1 | Notions de logique | 1 | 1-2 | Ch01 | 1.00 | en ligne (57), publié le 2026-12-30 |
| 2 | Ensembles et applications | 1 | 2-3 | Ch02, Ch03 | 1.01, 1.02 | en ligne (58) |
| 3 | Fonctions numériques | 1 | 3-5 | Ch04 | 1.02 | en ligne (55) |
| 4 | Barycentre | 1 | 5-7 | Ch05 | 1.00 | en ligne (57), publié le 2026-12-30 |
| 5 | Produit scalaire, étude analytique | 1 | 7-10 | Ch06 | 1.00 | en ligne (56), publié le 2026-12-30 |
| 6 | Calcul trigonométrique | 1 | 10-11 | Ch08 | 1.00 | **manquant** |
| 7 | Suites numériques | 1 | 11-13 | Ch07 | 1.00 | en ligne (71) |
| 8 | Limite d'une fonction | 1 | 13-14 | Ch09 | 1.00 | 80 questions en brouillon, verrouillé |
| 9 | Rotation | 1 | 15-16 | Ch10 | 1.00 | **manquant** |
| 10 | Dérivation | 2 | 1-2 | Ch11 | 1.00 | en ligne (91) |
| 11 | Étude et représentation des fonctions | 2 | 3-5 | Ch12 | 1.00 | **manquant** |
| 12 | Vecteurs de l'espace | 2 | 5-6 | Ch15 | 1.00 | **manquant** |
| 13 | Géométrie analytique de l'espace | 2 | 6-9 | Ch16 | 1.00 | **manquant** |
| 14 | Dénombrement | 2 | 9-11 | Ch13 | 1.00 | **manquant** |
| 15 | Produit scalaire dans l'espace | 2 | 11-13 | Ch17, §1-2 | 1.01 | **manquant** |
| 16 | Arithmétique dans ℤ | 2 | 14-16 | Ch14 | 1.00 | **manquant** |
| 17 | Produit vectoriel | 2 | 16-17 | Ch17, §3 | 1.01 | **manquant** |

Entre parenthèses : nombre de questions en ligne (QCM et exercices de méthode).

Pour chaque chapitre, le Drive contient le polycopié du prof, la série du cours et la série générale avec corrections, aux mêmes versions. Seule exception : la série générale de Ch03 n'a pas de numéro de version (fichier du 2026-11-25).

### Écarts à connaître

- La numérotation des dossiers du professeur n'est pas l'ordre officiel : trigonométrie avant suites ; vecteurs et analytique de l'espace avant dénombrement ; produit scalaire de l'espace avant arithmétique. Le site suivra l'ordre officiel.
- Le site classe « Limites » au semestre 2 ; la note 126 le met au semestre 1. Champ `semestre` corrigé le 2026-12-30 (information seulement, sans effet à l'écran).
- Le produit vectoriel n'a pas de dossier à lui : il est dans Ch17, section 3.
- Les `number` de `courses/sm/1bac/maths/index.json` seront changés à la publication de chaque chapitre, pas avant.

## Pour chaque chapitre manquant

1. Lire le polycopié en entier, puis ses capacités dans le programme.
2. Vérifier le cours (calculs avec SymPy, énoncés, hors programme) ; noter les erreurs.
3. Écrire les questions dans `drafts/` (`review.status: draft`), nouvelles, jamais copiées du cours ; `hard` vraiment difficile, avec pièges.
4. Contrôles, tous obligatoires avant d'approuver :
   - chaque réponse recalculée par un script séparé du champ `verify` ; chaque distracteur testable prouvé faux ;
   - comparaison avec les énoncés du cours et des deux séries : une question trop proche est réécrite ;
   - relecture de chaque énoncé, indice, correction et erreur fréquente ;
   - capacités citées valides, rien de hors programme, rien qui utilise un chapitre pas encore vu ;
   - `hard` plus difficile que les `medium` de la même sous-partie ;
   - affichage sur téléphone (375 px) : aucune erreur KaTeX, pas de formule beaucoup plus large que l'écran ;
   - `validate-courses`, `publish-approved --check`, `verify_math`, `check_math_text`, `tests/run.mjs`, `check-repo-safety`.
5. Publier (`--approve`, ligne dans `_historique`, numéros des chapitres dans `index.json`), puis mettre à jour ce plan et « Where we stopped ».

En cas de doute mathématique : la question reste en brouillon et va dans la liste ci-dessous.

## Doutes et erreurs à signaler au professeur

- **Logique (Ch01)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Produit scalaire : étude analytique (Ch06)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Barycentre dans le plan (Ch05)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.

- **En ligne, Dérivation, `d6-1-q3`** : on demande le « plus grand intervalle » où x³ − 3x est strictement décroissante et la réponse est ]−1 ; 1[. Le plus grand est [−1 ; 1]. À corriger.
- **En ligne, Dérivation, `d7-1-q2`** : la réponse est juste, mais la correction affirme « un extremum demande que f′ s'annule en changeant de signe ». C'est une condition suffisante, pas nécessaire. À reformuler.
- **En ligne, Dérivation, `d6-3-q1` et `d6-3-q2`** : la correction dit « croissante » / « décroissante » là où il faut « strictement ».

Les points sur la Dérivation avaient été signalés le 2026-12-13. Rien n'a été changé ici.
