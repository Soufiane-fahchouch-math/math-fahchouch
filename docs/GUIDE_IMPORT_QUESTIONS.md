# Guide : importer des questions

Vous préparez vos questions **en dehors du site** (Excel, ou avec Claude), puis vous les importez dans le tableau de bord professeur, onglet **« Import et révision »**.

> ⚠️ **Ne mettez jamais vos vraies questions de contrôle dans le dépôt GitHub** (il est public). Le fichier reste sur votre ordinateur ; vous le choisissez seulement dans le site.

## 1. Choisir un modèle

| Fichier | Pour qui |
|---|---|
| `templates/questions-template.csv` | Excel / LibreOffice (séparateur `;`) |
| `templates/questions-example.json` | Fichier préparé avec Claude |

Les deux contiennent un **exemple inventé** à remplacer.

## 2. Remplir une ligne (CSV)

| Colonne | Quoi mettre | Exemple |
|---|---|---|
| `id` | Un code court unique | `ch3-q1` |
| `level` | `tc`, `1bac` ou `2bac` | `1bac` |
| `skill` | Code de la compétence (voir `practice-bank/skills.json`) | `derivation` |
| `capacites` | Conseillé : capacités du programme officiel visées (codes de `sources-private/programme/tawjihat-sm-maths.json`), séparées par `\|`. Même niveau que `level`. | `1bac.derivation.c3 \| 1bac.derivation.c4` |
| `difficulty` | `easy`, `medium` ou `hard` | `easy` |
| `points` | Points de la question | `2.5` |
| `text` | L'énoncé, maths entre `$…$` | `Soit $f(x)=x^2$…` |
| `option_a` … `option_f` | **Les 6 choix** (pour un contrôle) | `$2x$` |
| `answer` | La lettre de la bonne réponse | `a` |
| `misconception_b` … | L'erreur typique de ce mauvais choix (facultatif mais conseillé) | `oublié le facteur 2.` |
| `explanation` | Les étapes, séparées par ` \| ` | `Étape 1 \| Étape 2` |
| `hint` | Un indice (facultatif) | |
| `figure_svg` | Une figure SVG (facultatif) | |
| `parent` | **Vide** pour une question ; l'`id` d'une question pour un exercice de sa **mini-banque** | `ch3-q1` |

**Mini-banque** : exercices d'entraînement liés à une question (2 à 6 choix). Nombre conseillé : **3** si la question est facile, **4** si moyenne, **5** si difficile.

Le texte de l'« erreur type » complète la phrase *« Tu as probablement… »* : commencez par un participe (`confondu…`, `oublié…`).

## 3. Importer et relire

1. Tableau de bord → **Import et révision** → choisir le fichier.
2. Un **rapport de vérification** s'affiche : choix manquants, bonne réponse absente, formule non fermée, etc.
3. Chaque question apparaît **« À relire »** avec la **vue élève**, la bonne réponse, les erreurs types, l'explication et la mini-banque.
4. Pour chaque question : **Approuver**, **Modifier** ou **Rejeter**.
   - Une question avec des **erreurs (en rouge)** ne peut pas être approuvée : modifiez-la d'abord.
   - Les **remarques (en orange)** n'empêchent pas l'approbation.
5. **Seules les questions approuvées** peuvent être utilisées dans les contrôles et les banques.

## 4. Astuces

- Maths : `$\dfrac{a}{b}$`, `$\sqrt{x}$`, `$x^2$`, `$\lim_{x\to+\infty}$`. Un `$` oublié = erreur signalée.
- Si un texte contient `;`, Excel le met automatiquement entre guillemets : c'est normal.
- Enregistrez le CSV en **UTF-8** pour garder les accents.
- Questions préparées avec une IA = **brouillon** : vérifiez toujours avant d'approuver.
