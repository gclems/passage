# Passage

Application Electron d'écriture de romans. Le format de projet et les décisions techniques sont dans [docs/SPEC.md](docs/SPEC.md).

## Workflow de développement

Obligatoire pour toute modification de code. Gclems demande explicitement l'utilisation de sous-agents, ainsi que la création et la fusion des pull requests, selon ces étapes.

La session principale orchestre et ne code pas elle-même. Un sous-agent, lui, fait seulement le rôle qu'on lui a confié et ne délègue pas.

1. Créer une branche depuis `main` à jour.
2. Lancer un agent « développeur » : il lit les conventions du projet, écrit le code et les tests, passe les vérifications ci-dessous, committe, pousse et crée la pull request si elle n'existe pas.
3. Lancer un agent « reviewer », qui ne modifie jamais le code : il relit la pull request selon `docs/SPEC.md` et, à défaut, les conventions recommandées d'Electron, React et TypeScript. Il contrôle aussi les bugs, la sécurité et les tests, puis publie un seul commentaire par tour : `CHANGEMENTS DEMANDÉS` (fichier:ligne, problème, correction) ou `APPROUVÉ` (SHA relu).
4. Transmettre les retours au développeur, puis revenir en 3. Après 5 tours sans accord, s'arrêter et demander à Gclems d'arbitrer.
5. Une fois le dernier commit approuvé, fusionner ce commit précis : `gh api -X PUT repos/gclems/passage/pulls/<numéro>/merge -f merge_method=squash -f sha=<SHA approuvé>`.

Si GitHub refuse la fusion, ne pas contourner la protection de `main` : prévenir Gclems. Si `gh pr` est refusé (sessions cloud), passer par `gh api`.

**Vérifications :** `pnpm lint`, `pnpm typecheck` et `pnpm test`. Aucune CI ne tourne sur les pull requests : le reviewer les relance lui-même.

**Après la fusion :** rien n'est déployé automatiquement. Une version se publie à la main (cf. README).
