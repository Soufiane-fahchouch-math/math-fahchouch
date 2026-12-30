# Plan : terminer le contenu 1ère Bac Sciences Mathématiques

Commencé le 2026-12-30. À lire en premier par toute session qui continue ce travail.

## État

- [x] Étape 0 : inventaire, ordre officiel, copie privée des sources.
- [ ] Étape 1 : chapitres manquants, un par un (voir le tableau). **8 sur 11 sont faits** (voir le tableau). Prochain : Vecteurs de l'espace (Ch15).

**Consignes du professeur (2026-12-30).** Travailler seul, un chapitre à la fois, sans poser de questions. Pour cette tâche seulement, l'assistant peut approuver, committer et pousser un chapitre lui-même, mais uniquement quand tous les contrôles passent. Son message est arrivé coupé (fin de l'étape 1, parties CHECKS et DRIVE absentes) ; il a répondu « kamal mn 3andk » (complète de ton côté). Lecture retenue, qui lui a été dite :

- CHECKS : les contrôles écrits plus bas, tous obligatoires.
- DRIVE : rien n'est modifié dans ses cours ; les erreurs trouvées sont notées ici.

## Ordre des chapitres

**Décision du professeur (2026-12-30)** : l'ordre est celui de la table des matières de son manuel, le même que ses dossiers du Drive. Il remplace l'ordre de la note 126 suivi jusque-là. Les `number` de `index.json` sont définitifs : un chapitre manquant y est déjà, verrouillé et sans leçon ; pour le publier, on remplit ses leçons et on retire `"locked"`.

| N° | Chapitre | Cours (Drive) | Sur le site |
|---|---|---|---|
| 1 | Notions de logique | Ch01 | en ligne (57) |
| 2 | Les ensembles | Ch02 | en ligne (19) |
| 3 | Les applications (id `ensembles-applications`) | Ch03 | en ligne (39) |
| 4 | Fonctions numériques | Ch04 | en ligne (55) |
| 5 | Barycentre | Ch05 | en ligne (57) |
| 6 | Analytique du produit scalaire dans le plan | Ch06 | en ligne (56) |
| 7 | Suites numériques | Ch07 | en ligne (71) |
| 8 | Trigonométrie | Ch08 | en ligne (48), publié le 2026-12-30 |
| 9 | Limite d'une fonction | Ch09 | 80 questions en brouillon, verrouillé |
| 10 | Rotation | Ch10 | en ligne (48), publié le 2026-12-30 |
| 11 | Dérivation | Ch11 | en ligne (91) |
| 12 | Étude de fonctions | Ch12 | en ligne (51), publié le 2026-12-30 |
| 13 | Dénombrement | Ch13 | en ligne (52), publié le 2026-12-30 |
| 14 | Arithmétique dans ℤ | Ch14 | en ligne (52), publié le 2026-12-30 |
| 15 | Vecteurs de l'espace | Ch15 | **manquant** |
| 16 | Analytique de l'espace | Ch16 | **manquant** |
| 17 | Produit scalaire dans l'espace (+ Produit vectoriel) | Ch17 | **manquant** |

Entre parenthèses : nombre de questions en ligne (QCM et exercices de méthode).

Pour chaque chapitre, le Drive contient le polycopié du prof, la série du cours et la série générale avec corrections, aux mêmes versions. Seule exception : la série générale de Ch03 n'a pas de numéro de version (fichier du 2026-11-25).

### À savoir

- « Ensembles et applications » a été séparé en deux chapitres. L'id `ensembles-applications` désigne maintenant « Les applications » : les anciens liens et la série continuent de marcher.
- La note 126 (répartition officielle par semaines) suit un autre ordre : trigonométrie avant suites, espace avant dénombrement et arithmétique. Vérifier qu'une question n'utilise pas un chapitre placé après dans l'ordre ci-dessus.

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
- **Arithmétique dans ℤ (Ch14)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Dénombrement (Ch13)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Étude de fonctions (Ch12)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Rotation (Ch10)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Trigonométrie (Ch08)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Produit scalaire : étude analytique (Ch06)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Barycentre dans le plan (Ch05)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.

- **En ligne, Dérivation, `d6-1-q3`** : on demande le « plus grand intervalle » où x³ − 3x est strictement décroissante et la réponse est ]−1 ; 1[. Le plus grand est [−1 ; 1]. À corriger.
- **En ligne, Dérivation, `d7-1-q2`** : la réponse est juste, mais la correction affirme « un extremum demande que f′ s'annule en changeant de signe ». C'est une condition suffisante, pas nécessaire. À reformuler.
- **En ligne, Dérivation, `d6-3-q1` et `d6-3-q2`** : la correction dit « croissante » / « décroissante » là où il faut « strictement ».

Les points sur la Dérivation avaient été signalés le 2026-12-13. Rien n'a été changé ici.
