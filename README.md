# passage

An Electron application with React and TypeScript

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [Biome](https://marketplace.visualstudio.com/items?itemName=biomejs.biome)

## Project Setup

### Install

```bash
$ pnpm install
```

### Development

```bash
$ pnpm dev
```

### Build

```bash
# For windows
$ pnpm build:win

# For macOS
$ pnpm build:mac

# For Linux
$ pnpm build:linux
```

## Publier une version

1. Dans GitHub, ouvrir **Actions**, puis **Release**, et cliquer sur **Run workflow** depuis `main`.
2. Saisir la version, supérieure à la précédente, sous la forme `1.2.3`.

Le workflow relance les vérifications, construit Passage pour Windows, Linux et macOS, puis publie la release et son tag. Si un build échoue, rien n'est publié. Le numéro de version vient de ce champ, pas de `package.json`.

Les applications installées trouvent ensuite la nouvelle version d'elles-mêmes (cf. [docs/SPEC.md](docs/SPEC.md), §12).

- **Première version :** les versions de Passage sans ce système ne se mettent pas à jour. La première release doit être téléchargée et installée à la main.
- **Windows :** l'application n'est pas signée. SmartScreen peut afficher un avertissement à cette première installation : « Informations complémentaires », puis « Exécuter quand même ».
- **macOS :** sans certificat Apple, chaque version s'installe à la main. macOS peut demander de l'autoriser dans Réglages Système, « Confidentialité et sécurité ».
