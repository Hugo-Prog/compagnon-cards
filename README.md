# Compagnon Cards

Appli gratuite, en français, pour apprendre Magic et s'entraîner au format limité : encyclopédie du jeu, explorateur d'extensions, ouverture de boosters simulée, scellé et construction de deck de 40 cartes, guides, puis parties contre une IA.

**En ligne** : https://hugo-prog.github.io/compagnon-cards/ (à partir de la v0.1.0), utilisable dans le navigateur sans rien installer.

**État** : préversion 0.4.0-beta.2 de la v0.4 « compagnon de table » (en cours), sur la base de la v0.3.0 :

- nouvelle charte « Nuit arcane » (sombre, lueurs dorées) et thème clair « Parchemin », animations réglables ; thèmes entièrement en variables ;
- « Mes cartes » : toute la collection, rangée par extension puis par lot, recherche sur toutes les cartes et vue « Toutes mes cartes » ;
- constituer un deck gardé avec ses vraies cartes : liste à cocher rangée comme un lot trié par couleur, progression gardée hors ligne ;
- les jetons restent dans le lot mais hors des decks ; un même deck ne se garde qu'une fois ;
- fiche d'une carte d'un deck ou d'un lot : carte précédente et suivante, capacités expliquées ;
- lexique des capacités (74 termes) dans les guides ;
- corrections de l'audit fonctionnel de la v0.3.0.

La 0.4.0-beta.2 (22 décembre 2026) est un correctif de la beta.1 : l'appli lit les nouvelles images WebP de Scryfall, qui retire ses anciennes images JPEG après le 1er janvier 2027, et respecte les limites de débit de son API. Les cartes sont rechargées à la première ouverture de chaque extension, et les extensions gardées hors ligne retéléchargent alors leurs images toutes seules ; une mise à jour de l'appli s'applique désormais dès la visite en cours. Détail dans `docs/versions/v0.4.0-beta.2.md`.

Déjà là depuis la v0.3.0 : saisie de ses cartes réelles par lot (numéro, nom ou galerie), sans aucun prix, lots multi-extensions et cartes bonus ; trois decks de 40 cartes proposés et expliqués à partir de ses cartes, échange avec la réserve, decks gardés et consultables hors ligne ; guides (construire son deck, tour de jeu, comment jouer chaque deck). Depuis la v0.2.0 : liste des extensions, galerie filtrable, fiche de chaque carte en français, « Garder hors ligne » et Réglages.

Pour finir la v0.4 : compteur de points de vie (avec pile ou face et dé), ambiances d'extension (Marvel's Spider-Man et Star Trek, en sombre et en clair) et scan de plusieurs cartes d'un coup. Ensuite, la v0.5 : ouverture de Play Boosters simulée et scellé, et un écran Extensions illustré, en tuiles ou en bandeaux, avec ses extensions favorites. Le périmètre de chaque version est dans `docs/versions/`, le cahier des charges dans `docs/`.

Compagnon Cards est un contenu de fan non officiel, autorisé dans le cadre de la Politique des contenus de fans. Ni approuvé, ni promu par Wizards. Certaines parties des matériaux utilisés sont la propriété de Wizards of the Coast. ©Wizards of the Coast LLC.

Données et images des cartes : Scryfall. Ce projet n'est ni produit ni soutenu par Scryfall.

Le scan de cartes lit les photos sur l'appareil avec [Tesseract.js](https://github.com/naptha/tesseract.js) (licence Apache 2.0) ; aucune photo ne quitte l'appareil.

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

Toutes les requêtes vers Scryfall passent par `src/infrastructure/scryfall/` : une seule à la fois, 2 par seconde au plus pour la recherche de cartes et 10 par seconde au plus pour le reste, arrêt de tous les appels pendant au moins 30 secondes après une réponse 429 (60 secondes quand une requête reste sans réponse alors que l'appareil est connecté : c'est ainsi qu'un navigateur présente ce 429), sans nouvel essai automatique, en-tête `Accept`, réponses validées, données gardées 7 jours en cache. Les images (WebP) gardées hors ligne sont téléchargées à 10 par seconde au plus et servies par le service worker en « cache d'abord » (`images-cache.config.ts`).

## Licence

Code : MIT (voir `LICENSE`). Aucune donnée ni image Scryfall n'est versionnée dans ce dépôt.
