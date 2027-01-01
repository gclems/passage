# Passage — Spécification du format de projet (v0.1, brouillon)

> Statut : brouillon de travail, 2026-10-01. Ce document fixe le format des fichiers d'un projet Passage et récapitule les décisions techniques. Tout ce qui n'est pas ici est hors périmètre ou ouvert (cf. §11).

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
| Git               | **`dugite`** (Git embarqué, utilisé par GitHub Desktop)                          | Git complet (merge, rebase, LFS) identique sur tous les OS, sans dépendance installée.                                                                                           |
| Éditeur           | **TipTap** (sur ProseMirror), partie open source uniquement                      | WYSIWYG : l'utilisateur ne voit jamais de Markdown. CodeMirror écarté (éditeur de source).                                                                                       |
| Schéma éditeur    | Strictement limité à ce que le Markdown de §6 représente                         | Garantit l'aller-retour sans perte.                                                                                                                                              |
| (Dé)sérialisation | `unified` / `remark` (mdast) + extensions maison                                 | Contrôle total de la sortie canonique (§6.3).                                                                                                                                    |
| YAML              | Bibliothèque `yaml` (eemeli) avec options de sortie fixées                       | Sortie déterministe, préservation possible des commentaires.                                                                                                                     |
| Export            | **Pandoc** en processus externe                                                  | EPUB, DOCX, PDF (via Typst ou LaTeX). La syntaxe de référence (§8) est native Pandoc.                                                                                            |
| Index             | Index entités/références en TS (processus principal)                             | Références inverses, liens cassés, renommage global, caches périmés.                                                                                                             |
| Architecture      | Accès système derrière des interfaces TS : `ProjectFs`, `GitService`, `Exporter` | Permet une future version web (relecteurs) ou un changement de plateforme.                                                                                                       |
| Collaboration     | Asynchrone, via Git (branches, propositions, fusion)                             | Assumé : pas de temps réel type Google Docs.                                                                                                                                     |
| Correcteur        | Correcteur Chromium au départ ; LanguageTool / Grammalecte envisagés             | Qualité du français.                                                                                                                                                             |

## 3. Arborescence d'un projet

```
mon-roman/
├── project.yaml            # métadonnées du projet et configuration
├── manuscript.yaml         # structure et ordre du manuscrit (uniquement)
├── manuscript/             # documents du manuscrit, à plat
│   ├── k3f9a2c1.md
│   ├── p8d1c4e7.md
│   └── …
├── entities/               # entités référençables, un dossier par type
│   ├── characters/
│   │   └── alice.yaml
│   └── places/
│       └── manoir.yaml
├── assets/                 # images et binaires (Git LFS)
├── .passage/               # état local de l'application (non versionné)
├── .gitattributes
└── .gitignore
```

- Tous les fichiers texte : **UTF-8 sans BOM, fins de ligne LF, une ligne vide finale**.
- `.passage/` est dans `.gitignore` (caches, index, préférences locales d'affichage).
- `.passage/recovery/` : textes modifiés que l'application n'a pas pu écrire dans leur fichier (conflit en suspens, échec d'écriture), un fichier JSON par document, proposés à la prochaine ouverture du projet.
- `.gitattributes` minimal :
  ```
  *.md    text eol=lf
  *.yaml  text eol=lf
  assets/** filter=lfs diff=lfs merge=lfs -text
  ```

## 4. `project.yaml`

```yaml
passage: 1 # version du format (obligatoire)
title: A tale of melted ice and cold fire
subtitle: null
authors:
  - Clément Grihon
language: fr # langue de rédaction (BCP 47)
summary: >
  A story about the paradoxical nature of ice and fire,
  where opposites coexist and influence each other.
statuses: # statuts disponibles pour les documents
  - draft
  - revised
  - final
entityTypes:
  - id: chars # préfixe utilisé dans les références
    folder: entities/characters
    label: Personnages
  - id: places
    folder: entities/places
    label: Lieux
```

- `passage` permet de migrer le format plus tard ; l'application refuse d'ouvrir une version supérieure à celle qu'elle connaît.
- Le titre et le résumé du livre vivent ici, **pas** dans `manuscript.yaml`.

## 5. Manuscrit

### 5.1 Documents : `manuscript/<id>.md`

- Tous les documents du manuscrit sont **à plat** dans `manuscript/`, quel que soit leur niveau (partie, chapitre, scène).
- Nom de fichier = **identifiant neutre et immuable** : 8 caractères `[a-z0-9]` aléatoires (ex. `s7b2e1f0.md`). Le nom ne porte ni ordre ni titre : déplacer ou renommer une scène ne renomme jamais le fichier.
- Tout document peut avoir du texte **et** des enfants (comme Scrivener).

Frontmatter :

```markdown
---
title: La porte fermée à clef
type: scene
status: draft
pov: chars.alice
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
| `status`  | non         | Une valeur de `project.yaml > statuses`.      |
| `pov`     | non         | Référence d'entité (`<type>.<id>`).           |
| `summary` | non         | Résumé (vue « fiches »).                      |
| `labels`  | non         | Liste de chaînes.                             |

Les dates de création/modification ne sont **pas** stockées : Git les fournit.

### 5.2 Structure : `manuscript.yaml`

Ne contient **que** l'ordre et l'imbrication, une entrée par ligne, pour des diffs lisibles et des fusions faciles.

```yaml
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

- Chaque `id` correspond à `manuscript/<id>.md` et apparaît **une seule fois** (dans `story` ou `trash`).
- Les commentaires `# Titre` sont **régénérés** par l'application à chaque écriture ; ils ne font pas foi.
- **Suppression douce** : supprimer un document le déplace dans `trash`. Le fichier `.md` n'est jamais supprimé, sauf « vidage de la corbeille » explicite (Git garde de toute façon l'historique).
- **Documents non classés** : un `.md` présent dans `manuscript/` mais absent du manifeste est affiché dans une section « Non classés ». Jamais ignoré, jamais supprimé.
- **Entrée orpheline** : un `id` du manifeste sans fichier est affiché comme erreur, non supprimé automatiquement.

### 5.3 Fusion de `manuscript.yaml`

Seule l'application écrit ce fichier. En cas de conflit Git, elle ne laisse pas de marqueurs de conflit à l'utilisateur :

1. Lire les trois versions : base, locale, distante (`git show :1:`, `:2:`, `:3:manuscript.yaml`).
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

Hors périmètre v1 : titres dans le corps (les titres viennent de la structure), listes, tableaux, HTML brut, liens web, images dans le texte.

### 6.2 Typographie

- Caractères stockés **littéralement** en Unicode, jamais en entités : tiret cadratin `—` (U+2014), guillemets `« »`, espace insécable (U+00A0), espace fine insécable (U+202F), points de suspension `…`.
- La saisie typographique française (espaces fines avant `; : ! ?`, guillemets) est assistée par l'éditeur ; le fichier contient le résultat.

### 6.3 Sérialisation canonique

Une même saisie produit **toujours** le même fichier, octet pour octet.

- **Une phrase par ligne** (_semantic line breaks_) : à l'intérieur d'un paragraphe, chaque phrase commence une nouvelle ligne. Le rendu Markdown est inchangé (retour à la ligne simple = espace).
  - Découpe par un algorithme **maison, déterministe et versionné** (fin de phrase `.`, `!`, `?`, `…` suivis d'une espace, avec liste d'abréviations : `M.`, `Mme`, `Dr`, etc.). Pas `Intl.Segmenter`, dont le comportement peut changer d'une version de Chromium à l'autre et créer des diffs parasites.
  - Pas de coupure si la suite commence par une minuscule (`« Viens ! » dit-il.`), ni après une lettre seule suivie d'un point (`J. R. R. Tolkien`), ni devant ce qui serait lu comme un bloc Markdown en début de ligne (`- `, `1. `, `#`, `>`…).
  - Règles et liste d'abréviations : `src/shared/markdown/sentences.ts` (version 1).
  - Pas de coupure à l'intérieur d'une référence ou d'un span.
- Paragraphes séparés par exactement une ligne vide.
- Espaces et sauts de ligne en bordure de paragraphe retirés.
- Échappements Markdown minimaux (seulement si nécessaire à l'aller-retour).
- Frontmatter : ordre des clés fixe (celui du tableau §5.1), champs vides omis.
- YAML : style bloc, chaînes non quotées quand c'est possible, indentation 2 espaces.

**Invariants testés en continu** sur un corpus de fichiers :

- `parse(serialize(doc)) == doc`
- `serialize(parse(md)) == md` pour tout `md` canonique

## 7. Entités

Un fichier par entité : `entities/<dossier du type>/<id>.yaml`.

```yaml
id: alice
firstname: Alice
lastname: Dupont
description: Fille aînée des Dupont, 17 ans au début du roman.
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

- `id` : obligatoire, `[a-z0-9-]+`, **immuable** après création ; le nom du fichier doit lui correspondre (incohérence signalée). L'id n'est pas le nom affiché : Alice renommée Alicia garde l'id `alice`.
- Le type est déduit du dossier (`project.yaml > entityTypes`). Une entité est désignée par `<type>.<id>`, ex. `chars.alice`.
- Champs libres autorisés (`firstname`, `description`, etc.).
- **Alias** : `id` (unique dans l'entité), `value`, `context` (facultatif, affiché comme indication, jamais bloquant).
- **Valeurs multilingues** : une valeur est soit une chaîne (langue du projet), soit une table `{ <langue>: <texte> }`.
- **Alias implicites** : tout champ scalaire de premier niveau (`firstname`, `lastname`…) est utilisable comme alias, sans contexte.
- Les alias se stockent **en minuscules naturelles** (« la jeune fille ») ; la majuscule de début de phrase est appliquée automatiquement.

## 8. Références d'entités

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
- **Caches périmés** (ex. après une fusion modifiant un YAML) : détectés par l'index, mise à jour proposée.
- **Référence cassée** (entité ou alias inexistant) : signalée, le texte en cache reste affiché. Rien n'est supprimé.

## 9. Collaboration et Git

### 9.1 Vocabulaire de l'interface

| Git          | Passage                     |
| ------------ | --------------------------- |
| commit       | version                     |
| branche      | piste (variante de travail) |
| pull request | proposition de modification |
| merge        | intégrer                    |
| conflit      | divergence à arbitrer       |
| push / pull  | synchroniser                |

### 9.2 Conventions

- Messages de version générés par l'application (modifiables) ; un renommage d'entité = une version dédiée (« Renommage : Alice → Alicia »).
- Conflits sur `.md` : présentés dans une interface dédiée à la prose (la découpe une phrase par ligne limite leur portée).
- Conflits sur `manuscript.yaml` : fusion structurelle (§5.3).
- Conflits sur les YAML d'entités : fusion par clé, arbitrage des seuls champs en conflit.

## 10. Invariants de validation (à l'ouverture d'un projet)

1. `project.yaml` présent et `passage` connu.
2. Chaque `id` du manifeste apparaît une fois et a son fichier ; sinon, erreur affichée.
3. Chaque `.md` hors manifeste est listé dans « Non classés ».
4. Chaque entité : `id` = nom de fichier, ids d'alias uniques.
5. Chaque référence : entité et alias résolus ; caches à jour ; sinon, avertissement.

## 11. Questions ouvertes (hors v0.1)

- **Commentaires et suggestions de relecture** : CriticMarkup en ligne (`{++ ++}`, `{-- --}`, `{>> <<}`) ou fichiers annexes ancrés ?
- **Traductions** : structure (manuscrit par langue ? alignement par paragraphe ?), suivi des passages source modifiés depuis la dernière synchronisation.
- **Recherche / notes** : dossier `research/` hors manuscrit, formats acceptés.
- **Version web pour relecteurs** et hébergement (GitHub, GitLab, Gitea, serveur Passage ?).
- **Modèles d'export** Pandoc (gabarits EPUB / PDF).
- **Correcteur** : intégration LanguageTool / Grammalecte.
