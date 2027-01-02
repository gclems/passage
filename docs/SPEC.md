# Passage — Spécification du format de projet (v0.1, brouillon)

> Statut : brouillon de travail, mis à jour le 2027-01-01. Ce document fixe le format des fichiers d'un projet Passage et récapitule les décisions techniques. Ce qui n'est pas encore implémenté est marqué **Proposition**. Tout ce qui n'est pas ici est hors périmètre ou ouvert (cf. §11).

## 1. Vision et principes

Passage est une application de bureau d'écriture de romans et nouvelles. Le manuscrit et ses métadonnées sont des fichiers texte (`.md` + YAML) dans un dépôt Git, ce qui apporte historique, variantes, revue et collaboration.

Principes directeurs :

1. **Fichiers ouverts et lisibles sans Passage.** Un projet doit rester compréhensible dans un éditeur de texte, sur GitHub, et exportable par Pandoc sans l'application.
2. **Git est invisible pour l'utilisateur.** Aucun terme Git dans l'interface (cf. §9).
3. **Diffs propres.** Chaque choix de format est fait pour qu'une modification produise le plus petit diff possible et le moins de conflits possibles.
4. **L'auteur décide.** L'application suggère (alias, contexte, audits) mais ne bloque ni ne réécrit jamais sans validation.
5. **Pas de perte de texte.** Aucune opération (fusion, suppression, référence cassée) ne fait disparaître du texte silencieusement.

## 2. Décisions techniques

| Sujet             | Décision                                                                         | Raison principale                                                                                                                                                                |
| ----------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plateforme        | **Electron + TypeScript + React**                                                | Un seul langage (TS) front et back ; Chromium identique sur tous les OS (éditeur et correcteur cohérents). Tauri écarté : exigerait du Rust dès que Git/perf deviennent sérieux. |
| Git               | **`dugite`** (Git embarqué, utilisé par GitHub Desktop)                          | Git complet (merge, rebase, LFS) identique sur tous les OS, sans dépendance installée (§9.2).                                                                                        |
| Éditeur           | **TipTap** (sur ProseMirror), partie open source uniquement                      | WYSIWYG : l'utilisateur ne voit jamais de Markdown. CodeMirror écarté (éditeur de source).                                                                                       |
| Schéma éditeur    | Strictement limité à ce que le Markdown de §6 représente                         | Garantit l'aller-retour sans perte.                                                                                                                                              |
| (Dé)sérialisation | `unified` / `remark` (mdast) + extensions maison                                 | Contrôle total de la sortie canonique (§6.3).                                                                                                                                    |
| YAML              | Bibliothèque `yaml` (eemeli) avec options de sortie fixées                       | Sortie déterministe, préservation possible des commentaires.                                                                                                                     |
| Export            | **Pandoc** en processus externe                                                  | DOCX et EPUB (§6.6) ; PDF plus tard (via Typst ou LaTeX). La syntaxe de référence (§8) est native Pandoc. |
| Index             | Index entités/références en TS (processus principal)                             | Références inverses, liens cassés, renommage global, caches périmés.                                                                                                             |
| Architecture      | Accès système derrière des interfaces TS : `ProjectFs`, `GitService`, `Exporter` | Permet une future version web (relecteurs) ou un changement de plateforme.                                                                                                       |
| Collaboration     | Asynchrone, via Git (branches, propositions, fusion)                             | Assumé : pas de temps réel type Google Docs.                                                                                                                                     |
| Correcteur        | Correcteur Chromium au départ ; LanguageTool / Grammalecte envisagés             | Qualité du français.                                                                                                                                                             |
| Mises à jour      | **`electron-updater`**, depuis les releases GitHub du dépôt public               | Aucun serveur ni jeton dans l'application (§12).                                                                                                                                 |

## 3. Arborescence d'un projet

```
Mon roman/
├── Mon roman.passage       # fichier d'entrée : métadonnées du projet (YAML)
├── books/                  # un dossier par tome
│   └── book1/
│       ├── manuscript.yaml # titre, structure et ordre du tome
│       ├── k3f9a2c1.md     # documents du tome, à plat
│       └── p8d1c4e7.md
├── notes/                  # un dossier par catégorie
│   ├── characters/
│   │   ├── config.yaml     # titre de la catégorie
│   │   └── main-character.md
│   └── places/
│       └── config.yaml
└── .passage/               # état local de l'application (non versionné)
```

- Tous les fichiers texte : **UTF-8 sans BOM, fins de ligne LF, une ligne vide finale**.
- `.passage/` contient son propre `.gitignore`, qui l'exclut en entier de Git.
- `.git/` : versions du projet (§9.2), créé avec la première d'entre elles.
- `.passage/recovery/` : textes modifiés que l'application n'a pas pu écrire dans leur fichier (conflit en suspens, échec d'écriture), un fichier JSON par document, proposés à la prochaine ouverture du projet.
- L'application n'écrit rien dans un projet du seul fait de l'ouvrir : un ancien format lisible (§5.2, §7) n'est converti que lorsqu'un fichier doit être modifié.
- **Proposition** : un dossier `assets/` pour les images et binaires (Git LFS), un `.gitignore` et ce `.gitattributes` minimal à la racine :
  ```
  *.md      text eol=lf
  *.yaml    text eol=lf
  *.passage text eol=lf
  assets/** filter=lfs diff=lfs merge=lfs -text
  ```

## 4. Fichier d'entrée : `<nom du projet>.passage`

Un fichier YAML à la racine du projet. C'est lui qu'on ouvre ; son dossier est la racine du projet, et son nom n'a pas de signification particulière.

```yaml
format: 1 # version du format
title: A tale of melted ice and cold fire
language: fr # langue du texte (BCP 47)
authors: # facultatif
  - Clément Grihon
books: # tomes dans l'ordre, par nom de dossier dans books/ (§5)
  - book1
statuses: # statuts proposés pour les documents (§5.1), facultatif
  - draft
  - revised
  - final
```

- `format` permet de migrer le format plus tard. L'application refuse d'ouvrir une version supérieure à celle qu'elle connaît, avant toute écriture. Absente ou invalide, la version n'empêche pas l'ouverture.
- `title` est le titre du projet ; chaque tome a le sien dans son `manuscript.yaml`.
- `language` est la langue du texte, à ne pas confondre avec celle de l'interface : césure, typographie (§6.2), correcteur (§6.5). Écrite à la création avec la langue de l'interface. Absente ou invalide, celle de l'interface est utilisée, sans que le fichier soit réécrit. L'auteur la change dans Fichier > Langue du texte ; une langue que le menu ne propose pas y est ajoutée tant que le projet l'utilise. Le fichier est relu juste avant l'écriture, son reste est conservé, et rien n'est écrit s'il est invalide.
- `authors` : auteurs, dans l'ordre, repris dans les exports (§6.6). Un seul nom, sans liste, est accepté. L'application ne permet pas encore de les saisir.
- `statuses` : statuts, dans l'ordre, écrits tels quels dans les documents. Absente ou vide, la liste est `draft`, `revised`, `final`. Ces trois noms sont affichés dans la langue de l'interface, les autres tels quels. L'application ne permet pas encore de modifier la liste.
- **Proposition** (aucune de ces clés n'est lue aujourd'hui) :

```yaml
subtitle: null
summary: >
  A story about the paradoxical nature of ice and fire,
  where opposites coexist and influence each other.
```

## 5. Manuscrit

Chaque tome a son dossier `books/<tome>/`, listé dans la clé `books` du fichier `.passage`, qui donne leur ordre.

- **Créer** un tome demande son titre. Le nom du dossier en est tiré comme celui d'une note (§7) : `[a-z0-9-]+`, unique dans `books/` et dans la liste sans tenir compte de la casse, jamais un nom réservé par Windows. Il est **immuable** : renommer un tome ne change que le `title` de son `manuscript.yaml`.
- **Ordonner** ne change que la clé `books`. Le fichier `.passage` est relu juste avant l'écriture, son reste et les commentaires des tomes sont gardés, et rien n'est écrit s'il est invalide.
- **Tome non listé** : un dossier de `books/` absent de la liste, mais qui contient un `manuscript.yaml` ou un `.md`, est affiché après les autres, avec une mention. Il s'utilise comme un autre tome, et n'est ajouté à la liste que si l'auteur le déplace ou place un tome listé après lui. La clé `books` peut donc manquer.
- **Tome introuvable** : un tome listé sans dossier est affiché comme erreur, jamais retiré automatiquement. L'auteur peut le retirer de la liste.
- Un nom est lu tel qu'il est écrit : `- 01` désigne le dossier `01`. Si `books` n'est pas une liste, rien n'y est écrit.
- Un nom qui ne diffère de celui du dossier que par la casse ou la forme des accents le désigne quand même. Un tome listé deux fois n'est affiché qu'une fois.
- **Supprimer** : après confirmation, avec la liste de ce qu'il contient, le dossier entier part à la corbeille de l'OS, puis le tome est retiré de la liste. Rien n'est supprimé si la corbeille échoue, si ce contenu a changé depuis, ou si un texte n'a pas pu être enregistré d'abord. Le dernier tome peut l'être aussi : le projet n'en a alors plus, et on peut en créer un autre.
- Un chapitre ne peut pas encore être déplacé d'un tome à l'autre.

### 5.1 Documents : `books/<tome>/<id>.md`

- Tous les documents d'un tome sont **à plat** dans son dossier, quel que soit leur niveau (partie, chapitre, scène).
- Nom de fichier = **identifiant neutre et immuable** : 8 caractères `[a-z0-9]` aléatoires (ex. `s7b2e1f0.md`), jamais un nombre pour YAML (`12345678`, `1234e567`). Il n'est pas répété dans l'en-tête. Le nom ne porte ni ordre ni titre : déplacer ou renommer une scène ne renomme jamais le fichier.
- Un nom lisible (`chapter1.md`, projets plus anciens) est un identifiant comme un autre : `chapter1`. Le fichier n'est pas renommé. Un ancien projet peut aussi désigner un fichier d'un sous-dossier du tome (`partie/ch`) ; l'application n'en crée jamais. Chaque nom entre deux `/` doit être valide : sont refusés les noms vides, commençant par un point (donc `.` et `..`) ou bordés d'espaces, `\` et les caractères de contrôle. Un chemin absolu est donc refusé aussi.
- Tout document peut avoir du texte **et** des enfants (comme Scrivener).

Frontmatter :

```markdown
---
title: La porte fermée à clef
type: scene
status: draft
pov: characters.alice
summary: Alice s'enferme pour échapper à Léo.
labels:
  - tension
---

Alice ferma la porte à clef.
```

| Champ     | Obligatoire | Description                                   |
| --------- | ----------- | --------------------------------------------- |
| `title`   | oui         | Titre affiché dans l'arborescence.            |
| `type`    | oui         | `part`, `chapter`, `scene` ou `text` (libre). |
| `status`  | non         | Une valeur de `statuses` (§4).                |
| `pov`     | non         | Note : `<dossier de sa catégorie>.<id>` (§7). |
| `summary` | non         | Résumé, sur une ou plusieurs lignes.          |
| `labels`  | non         | Liste de chaînes.                             |

Un document sans `title` est affiché sous le nom de son fichier. Un `type` absent ou inconnu est gardé, et traité comme un chapitre.

La fiche du document affiché, dans la barre de droite sous le compteur, permet de modifier ces champs, sauf le titre. Une note n'en a pas.

- Le fichier est relu juste avant l'écriture, et seule la clé visée y change : le texte, les autres clés, les commentaires et les fins de ligne sont gardés au caractère près. Dans une forme YAML inhabituelle (en-tête entier entre accolades, par exemple), l'en-tête est réécrit sans rien perdre. Une nouvelle clé est placée selon l'ordre du tableau.
- Un champ vidé est retiré, sauf si un commentaire le suit : la clé et le commentaire restent.
- En-tête invalide : rien n'est écrit, et la fiche est en lecture seule. De même pour un champ dont la valeur n'a pas la forme attendue.
- Changer le type ne déplace rien dans la structure.
- Un statut absent de la liste, ou un point de vue dont la note est introuvable, est gardé et affiché tel quel.
- Point de vue : les notes proposées sont celles du dossier `characters` (ou `chars`, `personnages`), à défaut toutes. Une note sans `id` utilisable ne peut pas être choisie.
- Une étiquette que le document a déjà, à la casse et aux accents près, n'est pas ajoutée.
- Le résumé est enregistré au fil de la saisie, avec les textes (`|-` s'il a plusieurs lignes). S'il a aussi changé sur le disque, les deux versions sont montrées et l'auteur choisit ; rien n'est écrit avant. Un type, un statut ou un point de vue changé ailleurs entre-temps n'est pas écrasé non plus : la nouvelle valeur est affichée. Ajouts et retraits d'étiquettes s'appliquent à la liste du disque.

Les dates de création/modification ne sont **pas** stockées : Git les fournit.

### 5.2 Structure : `manuscript.yaml`

`books/<tome>/manuscript.yaml` ne contient **que** le titre du tome, l'ordre et l'imbrication, une entrée par ligne, pour des diffs lisibles et des fusions faciles.

```yaml
title: Tome 1
story:
  - id: a1b2c3d4 # Intro
  - id: k3f9a2c1 # Partie 1
    children:
      - id: p8d1c4e7 # Chapitre 1
        children:
          - id: s7b2e1f0 # La porte fermée à clef
          - id: s1a9f3b8 # Le dîner
trash:
  - id: s0c4d8a5 # Ancienne ouverture
```

Règles :

- Clés dans cet ordre : `title`, `story`, `trash`, puis les clés inconnues de l'application, qu'elle conserve (y compris dans une entrée, entre `id` et `children`). Une liste vide s'écrit `[]`, `children` est alors omis.
- Chaque `id` correspond à `books/<tome>/<id>.md` et apparaît **une seule fois** (dans `story` ou `trash`).
- Les commentaires `# Titre` sont **régénérés** par l'application à chaque écriture ; ils ne font pas foi. Celui d'un document dont le fichier est illisible ou absent est gardé, et sert à l'afficher.
- L'application modifie toujours la version du disque, relue juste avant l'écriture. Si le fichier a changé pendant l'opération, celle-ci est refaite sur la nouvelle version. Renommer un document change son `title` et ce commentaire, sans convertir un fichier d'une autre forme.
- **Lecture tolérante** : un identifiant invalide ou en double est ignoré, ses enfants prenant sa place ; un élément illisible est conservé à l'écriture. Les clés inconnues d'un document en double sont réunies. L'écriture est refusée si elles se contredisent, ou si les listes utilisent des références YAML (`*nom`), qui sont lues mais ne peuvent pas être réécrites sans perte. L'ancienne clé `structuration` (`- chapter1.md` ou `- chapter1.md: [...]`, y compris `partie/ch.md`) est lue comme `story`, et devient `story` à la prochaine écriture du fichier.
- **Suppression douce** : supprimer un document le déplace, avec ses enfants, à la fin de `trash` ; le restaurer le remet à la fin de `story`. Le fichier `.md` n'est jamais supprimé, sauf « vidage de la corbeille » explicite, qui l'envoie à la corbeille de l'OS. Un document dont le fichier n'a pas pu être supprimé, ou dont le texte n'a pas pu être enregistré d'abord, reste dans `trash`.
- **Documents non classés** : un `.md` présent dans le dossier du tome mais absent du manifeste est affiché dans la liste « Non classés » du tome (§6.9), sous-dossiers compris, d'où il peut être ajouté à `story`. Jamais supprimé. Seuls les fichiers et dossiers cachés (nom commençant par un point) sont ignorés.
- **Entrée orpheline** : un `id` du manifeste sans fichier est affiché comme erreur, non supprimé automatiquement. L'auteur peut le retirer de la liste ; ses enfants prennent alors sa place.
- **Fil d'Ariane**, au-dessus du texte : projet > ancêtres du document dans `story` ou `trash` > document, avec le tome après le projet s'il y en a plusieurs ; projet > catégorie > note pour une note.

### 5.3 Fusion de `manuscript.yaml` (proposition)

Seule l'application écrit ce fichier. En cas de conflit Git, elle ne laisse pas de marqueurs de conflit à l'utilisateur :

1. Lire les trois versions : base, locale, distante (`git show :1:`, `:2:`, `:3:books/<tome>/manuscript.yaml`).
2. Fusion structurelle à trois voies **par identifiant** : ajouts des deux côtés conservés, déplacements et suppressions non contradictoires appliqués.
3. Seuls les cas réellement contradictoires (même document déplacé à deux endroits différents, par exemple) sont présentés à l'utilisateur pour arbitrage.
4. Écriture du résultat canonique, puis vérification des non-classés.

## 6. Markdown de Passage

### 6.1 Sous-ensemble autorisé (v1)

| Élément                                          | Syntaxe canonique                         |
| ------------------------------------------------ | ----------------------------------------- |
| Paragraphe                                       | texte, séparé par une ligne vide          |
| Italique                                         | `*texte*`                                 |
| Gras                                             | `**texte**`                               |
| Saut de ligne dans un paragraphe (poème, lettre) | `\` en fin de ligne                       |
| Séparateur de scène                              | `* * *` seul sur sa ligne                 |
| Citation / épigraphe / lettre                    | `> texte`                                 |
| Note de bas de page                              | `[^1]` + `[^1]: texte` en fin de document |
| Petites capitales                                | `[texte]{.smallcaps}`                     |
| Référence d'entité                               | `[texte]{ref=… alias=…}` (§8)             |

Notes et spans (petites capitales, références) sont conservés à l'enregistrement, mais encore affichés en texte brut ; leur rendu et leur saisie sont des **propositions**.

- Étiquettes de notes, noms et valeurs d'attributs : lettres et chiffres, séparés par des tirets ou un `_` ; une valeur peut contenir des points, ou être entre guillemets doubles (`alias="l’été"`) avec alors tout caractère sauf `"`, `\`, `*`, `_`, `` ` ``, `<`, `>`, `&`, `{`, `}`, `[` et `]`. Attributs séparés par une espace. Tout autre crochet est du texte, écrit `\[`.
- Une définition de note commence un paragraphe et tient en un seul paragraphe ; les définitions sont séparées par une ligne vide.

Hors périmètre v1 : titres dans le corps (les titres viennent de la structure), listes, tableaux, HTML brut, liens web, images dans le texte.

### 6.2 Typographie

- Caractères stockés **littéralement** en Unicode, jamais en entités : tiret cadratin `—` (U+2014), guillemets `« »`, espace insécable (U+00A0), espace fine insécable (U+202F), points de suspension `…`.
- Si la langue du texte est le français, l'éditeur aide à la saisie ; le fichier contient le résultat :

| Frappe                               | Résultat                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `;` `!` `?`                          | précédés d'une espace fine insécable (U+202F)                                                  |
| `:`                                  | précédé d'une espace insécable (U+00A0)                                                        |
| `"`                                  | `«` ou `»` selon ce qui précède, avec une espace insécable (U+00A0) à l'intérieur              |
| `«` `»`                              | avec la même espace intérieure                                                                 |
| `'`                                  | `’`                                                                                            |
| `...`                                | `…`                                                                                            |
| `--`                                 | `—`                                                                                            |
| `- ` ou `-- ` en début de paragraphe | `—` suivi d'une espace insécable (U+00A0), pour un dialogue                                    |

- Une espace ordinaire tapée avant un signe devient l'espace insécable voulue ; celle tapée après `«` ou un tiret de dialogue est retirée, puisqu'elle y est déjà. Une espace insécable déjà là n'est jamais doublée.
- `"` s'ouvre en début de ligne, ou après une espace, un tiret, une apostrophe, une parenthèse ou un deux-points ; sinon il se ferme. Si un `«` est déjà ouvert dans le paragraphe, `"` le ferme, même après une espace, un deux-points ou un tiret collé (`« Mais je —"`) ; il n'ouvre alors que collé à une parenthèse, un crochet ou une apostrophe, en début de ligne, ou après un tiret suivi d'une espace. Des guillemets imbriqués ne sont donc pas reconnus (`"Le "Titanic" coule"`) : ceux de l'intérieur se tapent `“ ”`.
- Pas d'espace en début de ligne, ni entre deux signes (`?!`, `!!`, `…?`), ni après une parenthèse ou un crochet ouvrant (`(!)`). Après un chiffre, `:` reste collé (`10:30`), sauf si une espace le suit (`En 1945 : `).
- Rien ne change dans une adresse web, dans les attributs d'un span ou d'une référence (`{ref=…}`), ni dans une définition de note (`[^1]: …`).
- Seule la frappe est concernée, jamais le texte existant, chargé ou collé. Chaque remplacement s'annule seul par Ctrl+Z, ou par Retour arrière juste après lui : on retrouve ce qu'on a tapé.
- Réglage de l'application, actif par défaut : Fichier > Typographie française automatique.
- Règles : `src/renderer/src/routes/project/-components/editor/typography-rules.ts`.

### 6.3 Sérialisation canonique

Une même saisie produit **toujours** le même fichier, octet pour octet.

- **Une phrase par ligne** (_semantic line breaks_) : à l'intérieur d'un paragraphe, chaque phrase commence une nouvelle ligne. Le rendu Markdown est inchangé (retour à la ligne simple = espace).
  - Découpe par un algorithme **maison, déterministe et versionné** (fin de phrase `.`, `!`, `?`, `…` suivis d'une espace, avec liste d'abréviations : `M.`, `Mme`, `Dr`, etc.). Pas `Intl.Segmenter`, dont le comportement peut changer d'une version de Chromium à l'autre et créer des diffs parasites.
  - Pas de coupure si la suite commence par une minuscule (`« Viens ! » dit-il.`), ni après une lettre seule suivie d'un point (`J. R. R. Tolkien`), ni devant ce qui serait lu comme un bloc Markdown en début de ligne (`- `, `1. `, `#`, `>`…).
  - Règles et liste d'abréviations : `src/shared/markdown/sentences.ts` (version 1).
  - Pas de coupure à l'intérieur d'une référence ou d'un span, ni devant `[^1]:`. Un appel de note ou une fin de span collés à la ponctuation finale (`Fin.[^1] Suite.`) n'empêchent pas la coupure.
- Paragraphes séparés par exactement une ligne vide.
- Espaces et sauts de ligne en bordure de paragraphe retirés.
- Échappements Markdown minimaux (seulement si nécessaire à l'aller-retour).
- Frontmatter : ordre des clés et champs inconnus conservés. Une clé ajoutée par l'application l'est dans l'ordre du tableau §5.1, et un champ vidé est omis. Un texte long reste sur sa ligne.
- YAML : style bloc, chaînes non quotées quand c'est possible, indentation 2 espaces.

**Invariants testés en continu** sur un corpus de fichiers :

- `parse(serialize(doc)) == doc`
- `serialize(parse(md)) == md` pour tout `md` canonique

### 6.4 Comptage

Mots et signes sont comptés sur le texte visible, de la même façon dans l'éditeur et dans les fichiers.

- Ne comptent pas : l'en-tête, le balisage Markdown, les séparateurs de scène, les crochets et attributs d'un span ou d'une référence (`[Alice]{ref=…}` compte pour `Alice`), les appels de note et les définitions de note entières.
- **Mot** : suite de caractères sans espace (insécable comprise) ni tiret cadratin, contenant au moins une lettre ou un chiffre. `l'ami`, `aujourd'hui`, `peut-être` et `10 000` (espace insécable) sont un seul mot ; `«`, `!` et `—` seuls n'en sont pas.
- **Signe** : tout caractère visible ou espace. Un saut de paragraphe ou de ligne, et les espaces en bordure, que l'enregistrement retire, n'en sont pas. Une lettre et son accent combinant en font un.
- Le total d'un tome est celui de `story` : ni la corbeille, ni les non classés, ni les notes. Un texte non enregistré remplace celui du disque.

### 6.5 Correcteur

- Correcteur de Chromium, dans la langue du texte. Sous macOS, c'est le système qui choisit la langue.
- Sa langue est commune à toute l'application : elle suit la **fenêtre active** si plusieurs projets ouverts ont des langues différentes. Une session par fenêtre séparerait aussi leurs réglages d'affichage enregistrés.
- Sans dictionnaire pour cette langue, rien n'est souligné.
- Sous Windows et Linux, Electron télécharge les dictionnaires depuis un serveur de Google à la première utilisation d'une langue. En cas d'échec, le texte n'est pas vérifié et aucune erreur n'est affichée.

### 6.6 Export

Le tome affiché s'exporte en DOCX ou en EPUB, depuis Fichier > Exporter ou le menu de l'éditeur. Les textes modifiés sont enregistrés d'abord ; si l'un de ceux du tome ne peut pas l'être (conflit, échec), rien n'est exporté.

**Contenu** : `story`, dans l'ordre. Ni la corbeille, ni les non classés. Les documents dont le fichier est absent ou illisible sont listés ; l'auteur annule, ou exporte sans eux, et leurs enfants prennent alors leur place.

- Une `scene` n'a pas de titre. Tout autre document (`part`, `chapter`, type absent ou inconnu) a le sien, suivi de son texte.
- Le niveau d'un titre est sa profondeur dans l'arborescence, sans compter les scènes au-dessus de lui : une partie à la racine est de niveau 1 et ses chapitres de niveau 2 ; un chapitre à la racine est de niveau 1. Six niveaux au plus : au-delà, le sixième.
- Un séparateur est ajouté entre deux scènes qui se suivent sans titre entre elles, sauf si l'auteur en a déjà écrit un au bord de l'une d'elles. Il n'y en a pas entre le texte d'un chapitre et sa première scène. Une scène sans texte est ignorée.
- Une référence ou un span est réduit à son texte, sauf `.smallcaps`. Les notes sont numérotées à la suite dans tout le fichier exporté (par chapitre à l'affichage d'un EPUB) : une étiquette ne vaut que dans son document. Un appel sans définition, une définition sans appel ou en double, et un appel dans une note restent visibles en texte brut.
- Le reste du texte est exporté au caractère près : aucune autre syntaxe n'est interprétée, ni guillemets, tirets ou espaces remplacés.
- Métadonnées : titre du tome, `authors` et `language` (§4), à défaut la langue de l'interface.

**Mise en forme** : sobre et fixe. DOCX : vrais styles Word (Titre 1, Corps de texte…), Times New Roman 12, interligne 1,5, alinéa, page A4 numérotée, nouvelle page pour les titres de niveau 1 et 2 ; modèle `resources/export/reference.docx`, produit par `scripts/build-reference-docx.mjs`. EPUB 3 : table des matières, une page par titre ; styles `resources/export/epub.css`.

**Pandoc** :

- Le tome est donné à Pandoc déjà analysé, dans sa représentation JSON, pas en Markdown : rien dans le texte ne peut être pris pour une syntaxe.
- Il n'est pas dans l'installateur. Au premier export, avec l'accord de l'auteur, l'application télécharge la version officielle depuis GitHub, une fois, dans son dossier de données. S'il ne démarre pas, plante ou n'écrit rien, l'application compare l'exécutable à la taille et à l'empreinte relevées à l'installation : absent ou différent, il est supprimé, et un nouveau téléchargement est proposé ; identique ou impossible à lire, il est gardé, car la cause peut être passagère (antivirus, mémoire). La version est figée dans `src/main/export/pandoc-release.ts`, avec l'empreinte SHA-256 de chaque archive, vérifiée avant l'extraction. Un Pandoc déjà présent sur l'ordinateur n'est jamais utilisé : une autre version donnerait un autre résultat.
- Ordinateurs pris en charge : Windows x64, macOS x64 et arm64, Linux x64 et arm64.
- Il est lancé sans shell et avec `--sandbox`. Il ne reçoit ni le chemin du projet ni celui du fichier exporté, que l'application écrit elle-même, d'un coup.

**Aperçu** (Fichier > Prévisualiser, ou le menu de l'éditeur) : le tome affiché, ou un autre, tel que l'export le donnerait, en lecture seule et sur toute la fenêtre.

- Il dessine le document même que l'export donne à Pandoc (`bookToPandoc`), pour Word ou pour l'EPUB : contenu, niveaux de titre, séparateurs et notes viennent de la même source. Il y ajoute ce que Pandoc ajoute : la page de titre et, si le texte d'un EPUB ne commence pas par un titre de niveau 1 (une scène, par exemple), celui du tome en tête du texte et dans la table des matières. Ni Pandoc, ni téléchargement, ni fichier écrit dans ce but.
- Comme pour l'export, les textes modifiés sont enregistrés d'abord, et un conflit ou un échec dans le tome empêche l'aperçu. Les documents absents, eux, sont seulement listés.
- La mise en forme recopie en CSS celle de l'export (`-components/preview/`) : la changer d'un côté oblige à la reporter de l'autre.
- La pagination n'est pas simulée. Une feuille commence où l'export change de page de lui-même, et peut être plus haute qu'une page ; les notes sont à sa fin. Les numéros de page ne sont pas montrés. Ceux des notes d'un EPUB le sont devant leur texte, alors que le fichier laisse la liseuse les présenter.

### 6.7 Recherche

Dans tout le projet (Ctrl+Maj+F, ⌘⇧F sous macOS) ou dans le document affiché (Ctrl+F, ⌘F), dans la barre de droite à la place du compteur.

- **Portée** : titres et texte visible (§6.4) des tomes, de leurs non classés et des notes, dans cet ordre ; la corbeille seulement sur demande. Le texte d'une note de bas de page est cherché, pas son étiquette. Un texte non enregistré remplace celui du disque. Un fichier absent ou illisible, ou un tome introuvable ou dont le `manuscript.yaml` est invalide, est signalé sans arrêter la recherche.
- La saisie est toujours du texte littéral. Sont équivalents : apostrophes droites et courbes ; espaces de toute sorte, même répétées, et saut de ligne ; guillemets droits, courbes et français, espace intérieure comprise ; `…` et `...`. Un trait d'union conditionnel est ignoré. Une expression est trouvée à travers une mise en forme ou un appel de note, jamais à cheval sur deux paragraphes.
- Par défaut, ni la casse ni les accents ne comptent : `eleve` trouve `Élève`, `coeur` trouve `cœur`. Options : les respecter, ou ne trouver que des mots entiers (`ami` est un mot entier dans `l'ami`).
- Un résultat ouvre son document et y sélectionne le passage. Si le texte a changé entre-temps et que le passage n'est plus identifiable sans ambiguïté, le document s'ouvre au début.
- Les résultats sont comptés en entier, mais 300 extraits au plus sont affichés, dont 50 par document, et 2 000 passages surlignés dans l'éditeur. F3 et Maj+F3 les parcourent tous, sauf ceux des titres.
- Correspondance : `src/shared/text-search.ts`.

### 6.8 Mode concentration et défilement « machine à écrire »

Deux réglages d'affichage indépendants, dans la barre d'outils et le menu Affichage. Ils ne changent ni le texte, ni l'annulation, ni l'enregistrement, et n'écrivent rien dans le projet.

**Mode concentration** (Ctrl+Maj+D, ⌘⇧D sous macOS) : ne laisse que le texte, et met la fenêtre en plein écran.

- Un bouton discret de chaque côté affiche ou masque la barre du projet et celle du compteur et de la fiche, toutes deux masquées à l'entrée. Ctrl+B et Ctrl+Maj+B (⌘B et ⌘⇧B sous macOS) aussi, sauf depuis le texte, où ils gardent leur effet habituel (gras et citation).
- Une barre affichée passe par-dessus les marges de la page : le texte et son défilement ne bougent pas. Sous 1 210 px de large environ (petite fenêtre, zoom), elle recouvre le bord du texte.
- On en sort par le même raccourci, le menu, un bouton toujours visible, ou Échap si rien d'autre ne l'utilise (dialogue, menu, recherche, champ d'une barre, composition de caractères).
- À la sortie, les barres et le plein écran sont comme avant. Le mode n'est pas rétabli au lancement.
- Une recherche ouverte est fermée à l'entrée. Ctrl+F montre la recherche, et la fermer remet la barre de droite comme elle était. Masquer cette barre ferme la recherche.
- Dialogues et messages s'affichent comme d'habitude. Si un texte ou un résumé modifié reste plus longtemps que le délai de l'enregistrement automatique sans être enregistré, un rappel reste affiché.

**Défilement « machine à écrire »** : la ligne du curseur reste au milieu pendant la frappe et aux flèches. Un clic, une sélection, la molette et la recherche ne la recentrent pas. Le défilement est immédiat, sans animation. Réglage de l'application, inactif par défaut.

### 6.9 Panneau du projet

Dans la barre de gauche, de haut en bas : projet, tome affiché, onglets Manuscrit et Notes, filtre, liste, pied. La liste est seule à défiler.

- **Tome affiché** : sa place, son nombre de chapitres (type `chapter`, à toute profondeur) et de mots (§6.4). Il ouvre la liste des tomes.
- **Mots** : ceux d'un document du manuscrit comprennent ses descendants. « – » s'il n'y en a pas, rien tant qu'un des fichiers n'est pas compté.
- **Filtre** : sur les titres seulement, équivalences du §6.7. Les ancêtres d'un titre trouvé restent affichés et sont dépliés, sans changer l'état de dépliage retrouvé ensuite. Le manuscrit ne peut pas être réordonné pendant ce temps.
- **Non classés et corbeille** du tome affiché : leur liste remplace celle des onglets. Leurs boutons ne sont là que s'ils ne sont pas vides.
- Ouvrir un document, d'où que ce soit, montre sa liste et sa ligne : tome, onglet, ancêtres dépliés. Un filtre qui le masque est effacé.

## 7. Notes et entités

Une note est un fichier Markdown : `notes/<catégorie>/<nom>.md`. Une entité (personnage, lieu…) n'est pas un autre type de fichier : c'est une note dont l'en-tête porte un `id` et, à terme, des alias.

```markdown
---
id: alice
title: Alice Dupont
---

Fille aînée des Dupont, 17 ans au début du roman.
```

- Chaque sous-dossier de `notes/` est une catégorie. Son `config.yaml` en donne le titre (`title`, ou `name` dans les projets plus anciens) ; à défaut, c'est le nom du dossier. Renommer une catégorie ne change que ce titre : le dossier garde son nom, le reste de `config.yaml` est conservé. Une ancienne clé `name` devient `title`, ou prend la même valeur si les deux existent.
- Nom de fichier **lisible et immuable** (`main-character.md`) : renommer la note ne change que son `title`. Les fichiers des projets existants ne sont pas renommés. À la création d'une note ou d'une catégorie, le nom est tiré du titre : `[a-z0-9-]+`, sans accents, 60 caractères au plus avant un éventuel `-2`, unique sans tenir compte de la casse, jamais un nom réservé par Windows.
- `id` : `[a-z0-9-]+`, **immuable** après création. Dans un nouveau projet, et pour une note créée par l'application, c'est le nom du fichier sans extension. Il n'est pas ajouté à une note existante. L'id n'est pas le nom affiché : Alice renommée Alicia garde l'id `alice`. Il sert à désigner la note dans `pov` (§5.1).
- **Suppression** : après confirmation, la note ou le dossier entier de la catégorie part à la corbeille de l'OS. La confirmation d'une catégorie montre tout ce que son dossier contient ; rien n'est supprimé si ce contenu a changé depuis, ou si un texte n'a pas pu être enregistré d'abord.

**Proposition** (les références et les alias ne sont pas implémentés) :

```yaml
id: alice
title: Alice Dupont
firstname: Alice
lastname: Dupont
aliases:
  - id: mother-nickname
    value:
      fr: Maman
      en: Mom
    context: Uniquement dans la bouche de Léo, ou en focalisation sur lui.
  - id: young-girl
    value:
      fr: la jeune fille
      en: the girl
    context: Narration, avant le chapitre 12 (avant sa majorité).
```

- Une entité est désignée par `<type>.<id>`, ex. `chars.alice`, où `<type>` est un préfixe choisi pour la catégorie dans son `config.yaml` (clé à définir), ou à défaut le nom de son dossier.
- Champs libres autorisés (`firstname`, etc.).
- **Alias** : `id` (unique dans l'entité), `value`, `context` (facultatif, affiché comme indication, jamais bloquant).
- **Valeurs multilingues** : une valeur est soit une chaîne (langue du projet), soit une table `{ <langue>: <texte> }`.
- **Alias implicites** : tout champ scalaire de premier niveau (`firstname`, `lastname`…) est utilisable comme alias, sans contexte.
- Les alias se stockent **en minuscules naturelles** (« la jeune fille ») ; la majuscule de début de phrase est appliquée automatiquement.

## 8. Références d'entités (proposition)

Seule la syntaxe (§8.1) est prise en compte aujourd'hui : elle est conservée à l'enregistrement.

### 8.1 Syntaxe

Syntaxe _bracketed span_ de Pandoc :

```markdown
[Alice]{ref=chars.alice alias=firstname} ferma la porte à clef.
[Maman]{ref=chars.alice alias=mother-nickname}, cria Léo.
[La jeune fille]{ref=chars.alice alias=young-girl} hésita.
[la fille du boulanger]{ref=chars.alice} l'observait.
```

- `ref` (obligatoire) : `<type>.<id>`.
- `alias` (facultatif) : id d'alias, ou champ scalaire de premier niveau. Résolution : `aliases[].id` d'abord, puis champs.
- Ordre canonique des attributs : `ref`, puis `alias`. Valeurs non quotées.

### 8.2 Deux comportements

|                               | Avec `alias` : **référence dynamique**                                                      | Sans `alias` : **annotation libre** |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------- |
| Texte entre crochets          | Cache de la valeur résolue (+ majuscule automatique)                                        | Texte de l'auteur                   |
| Édition dans l'éditeur        | Verrouillé ; si l'auteur le modifie, proposition de « détacher » (devient annotation libre) | Libre                               |
| Renommage de l'entité         | Cache mis à jour                                                                            | Inchangé                            |
| Références inverses, présence | Oui                                                                                         | Oui                                 |

Dans TipTap : une seule _mark_ `entityRef { target, alias? }`.

### 8.3 Cycle de vie

- **Insertion** : `@` ouvre une autocomplétion des entités et de leurs alias (avec contexte) ; ou sélection d'un texte → « Lier à… » (annotation libre).
- **Survol** : carte de l'entité.
- **Renommage** (modification d'une valeur d'alias) : l'application met à jour tous les caches, puis présente la liste des occurrences pour **revue par l'auteur** (élisions « de / d' », accords, etc.). La relecture humaine fait le reste ; pas de correction grammaticale automatique au-delà de la majuscule.
- **Caches périmés** (ex. après une fusion modifiant une note) : détectés par l'index, mise à jour proposée.
- **Référence cassée** (entité ou alias inexistant) : signalée, le texte en cache reste affiché. Rien n'est supprimé.

## 9. Versions, collaboration et Git

Les versions locales (§9.2) sont en place. Le reste est une **proposition**.

### 9.1 Vocabulaire de l'interface

| Git          | Passage                     |
| ------------ | --------------------------- |
| commit       | version                     |
| branche      | piste (variante de travail) |
| pull request | proposition de modification |
| merge        | intégrer                    |
| conflit      | divergence à arbitrer       |
| push / pull  | synchroniser                |

### 9.2 Versions locales

« Créer une version… » et « Versions… » sont dans le menu Fichier, le menu de l'éditeur et sa barre d'outils. Aucune version n'est créée d'elle-même, sauf autour d'une restauration.

**Créer** : tout ce qui est en attente est enregistré d'abord ; en cas d'échec ou de conflit en suspens, rien n'est créé. Le nom est facultatif, un nom daté est proposé. Si rien n'a changé, l'application le dit.

**Contenu** : le fichier `.passage`, `books/`, `notes/`, et `.gitignore` et `.gitattributes` à la racine. Un autre fichier du dossier n'est ni gardé, ni touché. Un lien symbolique parmi eux fait refuser la version, avec une explication : ses textes y passeraient pour supprimés. Sont exclus `.passage/`, les écritures en cours, les fichiers temporaires de Word, d'autres éditeurs et de l'OS, et ce qu'exclut un `.gitignore` (sauf un fichier déjà présent dans la dernière version, ou demandé par une restauration). Si un `.gitignore` exclut un texte, une structure ou le fichier `.passage`, l'application le nomme après chaque création ou restauration, et quand rien n'a changé. Les fichiers sont gardés à l'octet : ni filtre, ni conversion de fins de ligne, ni Git LFS.

**Parcourir** : 20 versions à la fois, avec le titre des éléments touchés. Une version s'ouvre en lecture seule, ses documents rangés comme ils l'étaient.

**Comparer** un document d'une version avec son état actuel (par défaut, saisie non enregistrée comprise) ou avec une autre version, de la plus ancienne à la plus récente. Rien n'est écrit.

- Un document est suivi par son chemin. Absent d'un côté, il est annoncé comme créé ou supprimé. Les changements du titre et de la fiche sont montrés avant le texte ; un autre changement de l'en-tête est signalé sans détail.
- Les paragraphes sont comparés d'abord, puis les mots de ceux qui ont au moins la moitié de leurs mots en commun ; les autres sont donnés comme supprimés et ajoutés. Un paragraphe déplacé apparaît donc supprimé, puis ajouté. « l’ » est un mot à part ; `aujourd’hui` et `peut-être` n'en font qu'un.
- Le texte est affiché mis en forme. Supprimé : barré ; ajouté : souligné ; le tout nommé aussi en toutes lettres. Les paragraphes inchangés sont repliés.
- Une différence qui ne se voit pas (sorte d'espace, d'apostrophe ou de trait d'union, caractère invisible, codage d'un accent, `...` et `…`) est signalée comme « Typographie ». Si seule la disposition du fichier diffère (retours à la ligne, lignes vides), l'application le dit au lieu de donner les textes pour identiques.
- « Citation » signale un paragraphe mis en citation ou retiré, et des citations réunies ou séparées : un paragraphe qui suit un ajout en tête de citation la porte donc aussi.
- Le calcul est borné : au-delà de 1000 différences, il s'appuie sur les paragraphes ou les mots uniques. Le résultat peut alors être moins fin, mais contient toujours les deux textes entiers.
- La même comparaison est proposée quand un fichier modifié dans l'éditeur a aussi changé hors de Passage, avant de choisir la version à garder. Le fichier est relu au moment du choix : s'il n'est plus celui qui a été comparé, rien n'est appliqué et l'auteur est prévenu.
- Code : `src/shared/text-diff/`, `src/shared/compare-documents.ts`.

**Restaurer** un document, ou tout le projet :

1. Tout est enregistré, puis l'état actuel est gardé dans une version de sauvegarde, s'il diffère de la dernière.
2. Chaque fichier est comparé à cette sauvegarde juste avant d'être remplacé ou retiré. S'il a changé entre-temps, la restauration s'arrête. Les écritures des autres fenêtres de Passage sur ce dossier attendent la fin.
3. Les textes sont écrits d'abord, puis la structure ; ce qui est en trop est retiré à la fin. Interrompue, la restauration laisse tout visible, et l'état d'avant est dans la version la plus récente.
4. Le résultat est gardé dans une nouvelle version. L'historique n'est jamais réécrit.

- Un document restauré absent de `manuscript.yaml` est dans les « Non classés ». Si le dossier de son tome n'existe plus, il faut restaurer tout le projet.
- Le fichier `.passage` ouvert garde son nom, et reprend le contenu de celui de la version.
- Un nom impossible sous Windows, un chemin qui sortirait du projet ou passerait par un lien fait refuser toute la restauration avant d'écrire.

**Dépôt** :

- Il est créé à la racine du projet avec la première version, d'un coup : ouvrir un projet ou lister ses versions n'écrit rien.
- Si l'auteur y a déjà un dépôt, les versions s'ajoutent à sa branche courante et les autres fichiers de celle-ci restent tels quels. Sa configuration et ses changements préparés ne sont pas touchés. Seules les versions qui touchent le projet sont listées.
- L'index suit chaque version, pour qu'un commit fait ensuite dans un autre logiciel ne ramène pas les textes à leur ancien contenu. Il n'est changé, sous son verrou, que s'il correspond exactement à la version précédente. Il reste tel quel si des changements y sont préparés, s'il est divisé, absent ou illisible, ou si son verrou a été oublié : `git status` montre alors les fichiers de la version comme modifiés, jusqu'à un `git reset`. La version est créée dans tous les cas.
- Refusés, avec une explication : un projet dans un sous-dossier d'un dépôt plus grand, une fusion ou un rebasage en cours, une HEAD détachée (ces deux cas restent lisibles), un dépôt SHA-256 ou `reftable`, un sous-module. Un worktree est accepté si son dépôt le désigne aussi.
- Un verrou de plus de dix minutes est considéré comme oublié.
- L'auteur d'une version est le premier de `authors`, à défaut « Passage », avec une adresse neutre. Aucune configuration Git de la machine n'est lue.

**Sécurité** : un projet reçu peut contenir un `.git` piégé. Git n'en lit ni la configuration, ni les hooks, ni les attributs : il travaille dans un dossier temporaire de l'application et n'emprunte au projet que ses objets. Les branches sont lues et écrites par l'application. Un dépôt qui emprunte les objets d'un autre (`objects/info/alternates`) ou contient un lien dans `objects/` est refusé. Seules des commandes de plomberie sont lancées, sans shell.

**Git fourni** : celui de `dugite`, lancé comme un programme séparé (GPLv2, licence dans `resources/licenses/git`). Seul son programme principal est dans l'installateur, sans Git LFS ni rien de ce qui sert au réseau : la synchronisation devra l'y remettre (`electron-builder.yml`, `scripts/pack-git.cjs`).

Code : `src/main/versions/`.

### 9.3 Conventions (proposition)

- Un renommage d'entité = une version dédiée (« Renommage : Alice → Alicia »).
- Conflits sur `.md` : présentés dans une interface dédiée à la prose (la découpe une phrase par ligne limite leur portée).
- Conflits sur `manuscript.yaml` : fusion structurelle (§5.3).
- Conflits sur l'en-tête des notes : fusion par clé, arbitrage des seuls champs en conflit.

## 10. Invariants de validation (à l'ouverture d'un projet)

1. Le `format` du fichier `.passage` n'est pas supérieur à celui que l'application connaît ; sinon, le projet n'est pas ouvert.
2. Chaque `id` d'un `manuscript.yaml` a son fichier ; sinon, erreur affichée.
3. Chaque `.md` d'un tome absent de son `manuscript.yaml` est listé dans « Non classés ».
4. Chaque tome listé a son dossier, sinon erreur affichée ; chaque dossier de tome non listé est affiché (§5).

**Proposition** (pas encore vérifié) :

5. Chaque entité : `id` unique dans sa catégorie, ids d'alias uniques.
6. Chaque référence : entité et alias résolus ; caches à jour ; sinon, avertissement.

## 11. Questions ouvertes (hors v0.1)

- **Commentaires et suggestions de relecture** : CriticMarkup en ligne (`{++ ++}`, `{-- --}`, `{>> <<}`) ou fichiers annexes ancrés ?
- **Traductions** : structure (manuscrit par langue ? alignement par paragraphe ?), suivi des passages source modifiés depuis la dernière synchronisation.
- **Recherche / notes** : dossier `research/` hors manuscrit, formats acceptés.
- **Version web pour relecteurs** et hébergement (GitHub, GitLab, Gitea, serveur Passage ?).
- **Modèles d'export** Pandoc (gabarits EPUB / PDF).
- **Correcteur** : intégration LanguageTool / Grammalecte.

## 12. Mises à jour de l'application

- **Source** : la dernière release publiée sur GitHub (`gclems/passage`). L'application n'envoie aucun texte ni jeton.
- **Recherche** : peu après le lancement, puis toutes les quatre heures, seulement dans une application empaquetée. Hors ligne ou en cas d'erreur, elle échoue sans message. « Rechercher les mises à jour… » (menu de l'application sur macOS, menu Aide ailleurs) donne toujours une réponse.
- **Indicateur** : pendant la recherche, puis le téléchargement, toutes les fenêtres l'indiquent en petit en haut au centre, dans la marge au-dessus du contenu : le bas est pris par les avis et les barres latérales. Il reste affiché au moins une seconde, pour être lisible, ne reçoit ni clic ni focus, et disparaît sans message, même en cas d'échec. Le mode concentration le masque.
- **Installation** : la nouvelle version se télécharge en arrière-plan, puis un avis propose « Redémarrer » ou « Plus tard ». Sans réponse, elle s'installe quand on quitte Passage, sans le relancer. Passage ne redémarre jamais de lui-même.
- **Pas de perte de texte** : l'installateur ne démarre qu'une fois toutes les fenêtres fermées (`will-quit`), donc après la question sur les modifications non enregistrées. Si l'auteur annule, rien n'est installé et le redémarrage demandé est oublié.
- Une fois une version prête, Passage n'en cherche plus d'autre avant le prochain lancement : un second téléchargement effacerait le premier.
- **Formats** : l'installateur Windows (par utilisateur, sans droits d'administrateur) et l'AppImage, si son dossier est modifiable, se mettent à jour seuls. macOS refuse de remplacer une application non signée : Passage y signale seulement la nouvelle version et ouvre sa page de téléchargement. Il en va de même pour les autres formats Linux.
- **Intégrité** : le fichier téléchargé doit avoir l'empreinte SHA-512 annoncée par la release, lue en HTTPS. Les applications ne sont pas signées par un certificat : la confiance repose sur le compte GitHub du dépôt.
- **Publication** : à la main, par le workflow `release.yml` (cf. README). La release n'apparaît qu'avec tous ses fichiers.
