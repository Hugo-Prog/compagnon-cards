# Compagnon Cards

Appli gratuite, en français, pour apprendre Magic et s'entraîner au format limité : encyclopédie du jeu, explorateur d'extensions, ouverture de boosters simulée, scellé et construction de deck de 40 cartes, guides, puis parties contre une IA.

**En ligne** : https://hugo-prog.github.io/compagnon-cards/ (à partir de la v0.1.0), utilisable dans le navigateur sans rien installer.

**État** : v0.3.0, « Mes cartes » et decks recommandés, avec le nouveau design et les guides :

- « Mes cartes » : saisie de ses cartes réelles par lot (numéro de collection, nom ou galerie), sans aucun prix ; cartes en tuiles, filtres par couleur, fiche de chaque carte avec sa note ; export et import d'un lot ;
- lots multi-extensions : une feuille bonus partagée (« Marvel Universe ») ou des cartes invitées s'ajoutent au lot de leur extension ;
- trois decks de 40 cartes proposés à partir de ses cartes, avec leurs raisons, la courbe de mana, les terrains à ajouter et les probabilités (calcul maison : rôles des cartes, synergies, loi hypergéométrique et simulation) ;
- échange d'une carte avec la réserve, decks gardés sur l'appareil et consultables hors ligne ;
- guides : construire son deck de 40 cartes, rappel du tour de jeu, et « comment jouer ce deck » sur chaque deck ;
- nouveau menu : barre d'onglets en bas sur téléphone, colonne à gauche sur PC ;
- cartes bonus rattachées à leur extension chargées avec elle, et cartes réhabillées affichées sous leur nom de collection (« Doc Ock, armé et dangereux ») ;
- fiche d'une carte : balayage gauche et droite sur téléphone, flèches du clavier sur PC.

Déjà là depuis la v0.2.0 : liste des extensions, galerie filtrable, fiche de chaque carte en français avec ses symboles et ses mots-clés, « Garder hors ligne » et l'écran Réglages.

Prochaine étape, la v0.4 : ouverture de Play Boosters simulée et scellé. Le périmètre de chaque version est dans `docs/versions/`, le cahier des charges dans `docs/`.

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

| Commande               | Rôle                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`          | Serveur de développement avec rechargement à chaud                                    |
| `npm test`             | Tests Vitest, une fois                                                                |
| `npm run test:watch`   | Tests Vitest relancés à chaque modification                                           |
| `npm run coverage`     | Tests et couverture (seuil de 80 % sur le domaine, l'application et l'infrastructure) |
| `npm run e2e`          | Tests de bout en bout Playwright, mode avion compris (Scryfall simulé)                |
| `npm run lint`         | ESLint, y compris la règle des couches                                                |
| `npm run typecheck`    | Vérification des types TypeScript                                                     |
| `npm run format`       | Mise en forme du code avec Prettier                                                   |
| `npm run format:check` | Vérifie la mise en forme sans rien modifier                                           |
| `npm run build`        | Build de production dans `dist/`                                                      |
| `npm run preview`      | Sert le build de production en local                                                  |

Avant le premier `npm run e2e`, installe le navigateur des tests une fois : `npx playwright install chromium`.

La CI (GitHub Actions, `.github/workflows/ci.yml`) a deux jobs sur chaque Pull Request vers `develop` ou `main` : lint, mise en forme, types, tests avec couverture et build ; puis le parcours dans un vrai navigateur avec Playwright.
Le déploiement (`.github/workflows/deploy.yml`) publie l'appli sur GitHub Pages à chaque mise à jour de `main`. La politique de sécurité (CSP) est dans `csp.config.ts`.

## Architecture

Clean architecture en quatre couches ; une règle ESLint vérifie le sens des dépendances.

```text
src/
  domain/          entités et règles métier pures (aucune bibliothèque)
  application/     cas d'usage et ports (interfaces)
  infrastructure/  adaptateurs : scryfall/ (file d'attente, client, schémas zod), db/ (Dexie),
                   offline/ (Cache Storage, stockage du navigateur), content/ (mots-clés)
  presentation/    React, React Router, stores Zustand
  composition-root.ts  branche les adaptateurs sur les cas d'usage
content/           textes rédigés par nous (définitions des mots-clés)
e2e/               tests Playwright, avec une extension fictive
```

Toutes les requêtes vers Scryfall passent par `src/infrastructure/scryfall/` : 10 requêtes par seconde au plus, en-tête `Accept`, réponses validées, données gardées 7 jours en cache. Les images gardées hors ligne sont téléchargées au même rythme et servies par le service worker en « cache d'abord » (`images-cache.config.ts`).

## Licence

Code : MIT (voir `LICENSE`). Aucune donnée ni image Scryfall n'est versionnée dans ce dépôt.
