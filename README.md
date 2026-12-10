# Compagnon Cards

Appli gratuite, en français, pour apprendre Magic et s'entraîner au format limité : encyclopédie du jeu, explorateur d'extensions, ouverture de boosters simulée, scellé et construction de deck de 40 cartes, guides, puis parties contre une IA.

**En ligne** : https://hugo-prog.github.io/compagnon-cards/ (à partir de la v0.1.0), utilisable dans le navigateur sans rien installer.

**État** : v0.1.0, le socle (projet, CI, accès à Scryfall, liste des extensions, mise en ligne). Prochaine version : v0.2, l'explorateur d'extensions. Le périmètre de chaque version est dans `docs/versions/`, le cahier des charges dans `docs/`.

Compagnon Cards est un contenu de fan non officiel, autorisé dans le cadre de la Politique des contenus de fans. Ni approuvé, ni promu par Wizards. Certaines parties des matériaux utilisés sont la propriété de Wizards of the Coast. ©Wizards of the Coast LLC.

Données et images des cartes : Scryfall. Ce projet n'est ni produit ni soutenu par Scryfall.

## Démarrer

Prérequis : Node 22 (voir `.nvmrc` ; avec nvm, `nvm use`).

```bash
npm install
npm run dev
```

L'appli s'ouvre sur http://localhost:5173.

## Commandes

| Commande               | Rôle                                                                          |
| ---------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`          | Serveur de développement avec rechargement à chaud                            |
| `npm test`             | Tests Vitest, une fois                                                        |
| `npm run test:watch`   | Tests Vitest relancés à chaque modification                                   |
| `npm run coverage`     | Tests et couverture (seuil de 80 % sur le domaine, l'application et Scryfall) |
| `npm run lint`         | ESLint, y compris la règle des couches                                        |
| `npm run typecheck`    | Vérification des types TypeScript                                             |
| `npm run format`       | Mise en forme du code avec Prettier                                           |
| `npm run format:check` | Vérifie la mise en forme sans rien modifier                                   |
| `npm run build`        | Build de production dans `dist/`                                              |
| `npm run preview`      | Sert le build de production en local                                          |

La CI (GitHub Actions, `.github/workflows/ci.yml`) lance lint, mise en forme, types, tests avec couverture et build sur chaque Pull Request vers `develop` ou `main`.
Le déploiement (`.github/workflows/deploy.yml`) publie l'appli sur GitHub Pages à chaque mise à jour de `main`. La politique de sécurité (CSP) est dans `csp.config.ts`.

## Architecture

Clean architecture en quatre couches ; une règle ESLint vérifie le sens des dépendances.

```text
src/
  domain/          entités et règles métier pures (aucune bibliothèque)
  application/     cas d'usage et ports (interfaces)
  infrastructure/  adaptateurs : scryfall/ (file d'attente, client, schémas zod), db/ (Dexie)
  presentation/    React, stores Zustand
  composition-root.ts  branche les adaptateurs sur les cas d'usage
```

Toutes les requêtes vers Scryfall passent par `src/infrastructure/scryfall/` : 10 requêtes par seconde au plus, en-tête `Accept`, réponses validées, liste des extensions gardée 7 jours en cache.

## Licence

Code : MIT (voir `LICENSE`). Aucune donnée ni image Scryfall n'est versionnée dans ce dépôt.
