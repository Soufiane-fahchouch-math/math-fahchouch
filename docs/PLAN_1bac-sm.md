# Plan : terminer le contenu 1ère Bac Sciences Mathématiques

Commencé le 2026-12-30. À lire en premier par toute session qui continue ce travail.

## État

- [x] Étape 0 : inventaire, ordre officiel, copie privée des sources.
- [x] Étape 1 : chapitres manquants, un par un (voir le tableau). **11 sur 11 sont faits** (voir le tableau). Prochain : les séries générales (faites par une autre session).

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
| 9 | Limite d'une fonction | Ch09 | en ligne (80 questions) |
| 10 | Rotation | Ch10 | en ligne (48), publié le 2026-12-30 |
| 11 | Dérivation | Ch11 | en ligne (91) |
| 12 | Étude de fonctions | Ch12 | en ligne (51), publié le 2026-12-30 |
| 13 | Dénombrement | Ch13 | en ligne (52), publié le 2026-12-30 |
| 14 | Arithmétique dans ℤ | Ch14 | en ligne (52), publié le 2026-12-30 |
| 15 | Vecteurs de l'espace | Ch15 | en ligne (43), publié le 2026-12-30 |
| 16 | Analytique de l'espace | Ch16 | en ligne (49), publié le 2026-12-30 |
| 17 | Produit scalaire dans l'espace (+ Produit vectoriel) | Ch17 | en ligne (80), publié le 2026-12-30 |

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

- **Rapports de relecture de Gemini et de ChatGPT (2026-12-30, chapitres 1 à 14)** : chaque remarque recalculée ; aucune erreur dans les questions en ligne. Une erreur trouvée par Claude dans un brouillon et corrigée : « Limite d'une fonction », `l3-1-q1`, explication f). Le chapitre a été ouvert le 2026-12-30, sur demande du professeur.
- **Logique (Ch01)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Produit scalaire dans l'espace et produit vectoriel (Ch17)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Géométrie analytique de l'espace (Ch16)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Vecteurs de l'espace (Ch15)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Arithmétique dans ℤ (Ch14)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Dénombrement (Ch13)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Étude de fonctions (Ch12)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Rotation (Ch10)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Trigonométrie (Ch08)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Produit scalaire : étude analytique (Ch06)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.
- **Barycentre dans le plan (Ch05)** : aucune erreur trouvée à la lecture du polycopié ; aucune question laissée en brouillon.

- **Dérivation** : `d6-1-q3` (le plus grand intervalle est [−1 ; 1]), `d7-1-q2`, `d6-3-q1` et `d6-3-q2` (« strictement ») **corrigées le 2026-12-30**.
- **Rotation** : formule cassée (`\circr`) dans `r4-2-q1` à `q4` et `r4-2-m1`, **corrigée le 2026-12-30**.

## Vérification du chapitre 17 (2026-12-30)

- Contenu : 64 QCM et 16 exercices de méthode, 80 éléments.
- Relecture séparée par Gemini (Helium High), DeepSeek (DeepThink) et ChatGPT (Think) : chacune a lu les 80 éléments. Chaque remarque a été recalculée.
- Corrigé avant la mise en ligne : aucune réponse fausse ; des explications d'erreurs fausses ou trop vagues (`z1-1-q1`, `z1-2-q2`, `z2-2-q3`, `z2-3-q4`, `z6-1-q2`) ; des justifications complétées (`z1-1-m1`, `z1-2-m1`, `z1-2-q4`, `z2-2-m1`, `z3-2-q1`, `z4-1-m1`, `z5-2-m1`) ; `z4-2-q4` et `z4-3-q4` remplacées, car leur paramètre dépassait les Tawjihat (exemples numériques seulement).
- Les éléments modifiés ont été relus par DeepSeek ou ChatGPT.

## Vérification des séries générales (2026-12-30)

- En ligne : énoncés des chapitres 1 à 17. Corrections en ligne pour les chapitres 1 à 4 seulement (ordre du professeur, 2026-12-30) ; les autres attendent la date donnée par le professeur.
- Chaque résultat recalculé par Claude (chapitres 1 à 4 : 34 contrôles ; 5 à 8 : 41 ; 10 à 17 : 55), puis relecture séparée par Gemini, DeepSeek et ChatGPT. Chaque remarque a été recalculée ; aucun résultat faux.
- Rotation, exercice 3 : si B = E, la droite (BE) n'existe pas ; si A est le milieu de [BE], alors M = A et le triangle AMN n'existe pas. Hypothèses « carrés distincts » et « M ≠ A » ajoutées ; version v1.01 enregistrée dans le Drive, à côté de la v1.00.
- Les fonctions numériques : exercices 17, 18 et 22 du fichier d'origine (avec E(x)) retirés, décision du professeur (2026-12-30) : les Tawjihat excluent les formes f(E(x)) et E(f(x)). Dans la correction de l'exercice 6, la ligne « D_f = ℝ » manquait : ajoutée.
- « Limite d'une fonction » (Ch09) : énoncé en ligne ; la question 3 de l'exercice 4, avec E(1/x), est retirée de la version du site (même décision que pour les fonctions numériques). Chaque résultat recalculé.
- Corrections des chapitres 1 à 4 : rédaction refaite selon la méthode du professeur, puis relecture par Gemini, DeepSeek et ChatGPT. Remarques retenues : « strictement » ajouté dans l'étude des composées, quelques précisions. Aucun résultat faux.

## Ce qui reste (2026-12-30)

- Séries générales : la date de publication des corrections des chapitres 5 à 17.
- Relecture par les IA de ce qui a été mis en ligne avant cette règle : rapports de Gemini et de ChatGPT déjà recalculés pour les chapitres 1 à 14 ; les chapitres 15 et 16 restent à faire relire.
