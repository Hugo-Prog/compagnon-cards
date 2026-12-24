# compagnon-cards : contexte pour Claude

Ce fichier est lu au début de chaque session. Il résume ce qui est décidé ; le détail est dans `docs/`.

## Le projet

PWA gratuite en français pour apprendre Magic: The Gathering et s'entraîner au format limité avant de jouer avec de vraies cartes :

- une encyclopédie du jeu ;
- un explorateur d'extensions ;
- « Mes cartes » : la collection de cartes réelles, saisie par lots, **sans aucun prix** (pur compagnon de jeu) ;
- des decks recommandés et expliqués à partir de ses cartes (calculs maison : rôles, synergies, probabilités), avec un guide pour jouer chaque deck ;
- l'ouverture de Play Boosters simulée ;
- le scellé (6 boosters) et la construction d'un deck de 40 cartes avec conseils ;
- le test de main.

Saisie, recommandation et deck forment une seule brique, réutilisée pour les cartes réelles et pour les boosters simulés. Ensuite viennent le draft (V2) et une IA adverse facile, moyenne puis difficile (V2 et V3). La référence est `docs/cahier-des-charges.md` (révisé le 11 décembre 2026) ; le périmètre de la version en cours est dans `docs/versions/`. Ne t'en écarte pas sans le dire.

## Avec qui tu travailles

Hugo : ancien développeur web (React, PHP/Symfony), aujourd'hui chef de projet, joueur occasionnel de scellé et de draft entre amis. Il n'est pas encore à l'aise avec Git et la CI/CD.

- À chaque étape Git, donne les commandes exactes (création de branche, add, commit, push, Pull Request, fusion, suppression de branche) et explique chacune en une ligne.
- Montre un schéma Gitflow (bloc `mermaid` gitGraph) dès qu'on crée, fusionne ou change de branche.
- Écris en français : code commenté, messages de commit, documentation.

## Règles juridiques et Scryfall (non négociables)

**Contenu de fan** (Politique des contenus de fans de Wizards)

- Appli gratuite : aucun paiement, aucune inscription obligatoire.
- Utilisable dans le navigateur sans installer la PWA.
- Mention « contenu de fan non officiel » visible.
- Nom de l'appli et du dépôt : `compagnon-cards` (affiché « Compagnon Cards »). Jamais de « Magic », de « The Gathering » ni de logo Wizards dans le nom.

**API Scryfall**

- Débit, une seule requête à la fois : au plus 2 requêtes par seconde sur la recherche de cartes (`/cards/search`, et aussi `/cards/named`, `/cards/random`, `/cards/collection` : 500 ms entre deux appels, l'appli en garde 600 par marge), au plus 10 par seconde sur les autres méthodes (100 ms). Les fichiers de `*.scryfall.io` (images) n'ont pas de limite. Source : https://scryfall.com/docs/api/rate-limits
- Une réponse 429 ne s'ignore jamais : tous les appels à l'API s'arrêtent au moins 30 secondes, et au moins le délai de l'en-tête `Retry-After` (60 secondes s'il est illisible, 10 minutes au plus), sans nouvel essai automatique. Une requête restée sans réponse alors que l'appareil est connecté déclenche le même arrêt, 60 secondes. La fin de l'arrêt est gardée dans `localStorage` : elle vaut après un rechargement et dans tous les onglets.
- Images WebP : les adresses se lisent dans `image_uris`, jamais fabriquées à la main : `thumb` (vignette), `grid` (carte), `display` (grande carte) et `art` (illustration seule). Les anciennes images JPEG `small`, `large`, `border_crop` et `art_crop` ne sont plus disponibles après le 1er janvier 2027 ; `normal` devient `jpeg`, seul JPEG gardé, et le PNG ne s'affiche plus directement. Source : https://scryfall.com/blog/new-webp-images-jpeg-deprecations-237
- En-têtes `User-Agent` et `Accept` obligatoires.
- Cache d'au moins 24 h.
- Pas de simple republication des données : l'appli doit apporter une valeur.
- Ni logo Scryfall, ni partenariat suggéré.

**Images des cartes**

- Jamais recadrées pour masquer l'artiste ou le copyright, ni déformées, filtrées ou marquées d'un filigrane.
- Avec l'illustration seule (`art`, anciennement `art_crop`), artiste et copyright sont affichés ailleurs dans l'écran.
- Illustration seule (décisions de Hugo, 20 décembre 2026) : l'illustration seule (`art`, anciennement `art_crop`) de **n'importe quelle carte de n'importe quelle extension, Universes Beyond compris**, peut servir de fond ou de bandeau **partout dans l'appli** (compteur de points de vie, en-têtes d'extension…), avec un dégradé sombre (`linear-gradient`) posé par-dessus pour la lisibilité. L'image elle-même n'est ni modifiée ni filtrée, et l'artiste (champ `artist`) et le copyright restent affichés dans la même vue, sur l'image ou juste à côté : ™ & © Wizards of the Coast, et pour Universes Beyond aussi celui de l'ayant droit de la licence (Marvel, CBS Studios, Square Enix…), tel qu'il est imprimé sur les cartes. Si l'ayant droit d'une carte n'est pas connu de l'appli (un Secret Lair, une licence toute nouvelle), le crédit dit « © leurs ayants droit respectifs » ; seule une carte sans artiste connu, ou sans illustration seule chez Scryfall, est montrée entière.
- Point de vigilance : la politique des contenus de fans de Wizards ne couvre pas la propriété d'autrui (son point 3) ; Wizards peut demander le retrait d'un contenu qui l'utilise. Si une telle demande arrive, on revient à la carte entière pour Universes Beyond.
- **Fresques reconstituées** (décision de Hugo, 24 décembre 2026) : plusieurs illustrations seules, ou plusieurs cartes entières, peuvent être posées bord à bord pour reformer l'image peinte sur plusieurs cartes, et servir de fond ou de bandeau comme une illustration seule.
  - Chaque pièce reste telle que Scryfall la sert : ni déformée, ni filtrée, ni retouchée à la jointure (pas de fondu, pas de correction de couleur, pas de remplissage). Seul un quart de tour est permis pour une carte imprimée couchée.
  - Seule entorse au « jamais recadrées » : le liseré blanc d'une carte d'art peut être rogné à l'affichage, en bandes droites, au plus court ; rien d'autre n'est coupé.
  - L'assemblage se fait à l'affichage, sur l'appareil : aucune image assemblée dans le dépôt.
  - L'artiste de chaque pièce et le copyright restent affichés dans la même vue, comme pour une illustration seule (ayant droit de la licence compris pour Universes Beyond).
  - Une fresque de cartes entières se montre entière, sans que le cadre de l'écran masque l'artiste ou le copyright imprimés.
  - La liste des fresques (numéros de cartes et disposition) est tenue à la main et validée par Hugo.

**Interdits**

- Aucune donnée ni image Scryfall dans le dépôt.
- Pas d'impression de cartes (proxies).
- Pas de code copié de Forge ou XMage (GPL) : on peut s'en inspirer pour comprendre, pas plus.

## Stack et architecture (décidées)

React, TypeScript strict et Vite ; vite-plugin-pwa (images en « cache d'abord ») ; Zustand ; Dexie (IndexedDB) ; zod ; dnd-kit ; graphiques en SVG maison. Tests avec Vitest, Testing Library et Playwright. GitHub Actions, déploiement sur GitHub Pages. Dépôt public depuis le 10 décembre 2026 : n'y mettre ni secret, ni donnée ou image Scryfall. GitHub Pages n'envoie pas d'en-têtes HTTP : la CSP passe par une balise `<meta>`.

- **Clean architecture** (décidée le 10 décembre 2026, détail dans `docs/versions/v0.1.0.md`) : quatre couches, chacune ne dépend que des précédentes, et une règle ESLint (`no-restricted-imports`) le vérifie.
  - `src/domain/` : entités et règles métier en fonctions pures, sans React, ni réseau, ni bibliothèque.
  - `src/application/` : cas d'usage et ports (interfaces dont ils ont besoin : `SetCatalog`, `SetCache`, `Clock`…).
  - `src/infrastructure/` : adaptateurs qui réalisent les ports (`scryfall/`, `db/`).
  - `src/presentation/` : React et stores Zustand ; elle appelle les cas d'usage, jamais l'infrastructure.
  - `src/composition-root.ts` : seul fichier qui branche les adaptateurs sur les cas d'usage.
  - Rester simple : interfaces TypeScript et fonctions, pas de conteneur d'injection de dépendances.
- **Accès à Scryfall** : tous les appels HTTP passent par `src/infrastructure/scryfall/` (file d'attente, débit, en-têtes, schémas zod). La politique de cache (durée, repli hors ligne) est un cas d'usage de `src/application/` ; le stockage est dans `src/infrastructure/db/`.
- **Règles** : composition des boosters, validité du deck, répartition des terrains et mulligan sont des fonctions pures testées (`src/domain/`). Le hasard est piloté par une graine, pour qu'une ouverture se rejoue à l'identique.
- **Composition des boosters** : un fichier par extension, `booster-profiles/<code>.json`, sourcé et corrigeable sans toucher au code. L'appli affiche « simulation approximative ».
- **Stockage** : pools et decks ne stockent que des identifiants de cartes. Les schémas versionnés (`schemaVersion`) ont des migrations testées.
- **Plus tard (V2)** : le moteur de partie et l'IA tourneront dans un Web Worker.

## Méthode

Gitflow : `main` (production), `develop` (intégration), `feature/*`, `release/x.y.z` et `hotfix/x.y.z`. Jamais de commit direct sur `main` ni sur `develop` : on passe par une branche, une Pull Request et une CI verte, puis on fusionne.

```mermaid
gitGraph
  commit id: "kit de démarrage"
  branch develop
  checkout develop
  branch feature/initialisation
  checkout feature/initialisation
  commit id: "chore: projet Vite"
  commit id: "feat(scryfall): file d'attente"
  checkout develop
  merge feature/initialisation id: "PR fusionnée"
  branch release/0.1.0
  checkout release/0.1.0
  commit id: "chore(release): 0.1.0"
  checkout main
  merge release/0.1.0 tag: "v0.1.0"
  checkout develop
  merge release/0.1.0
```

- **Commits** : Conventional Commits en français, par exemple `feat(boosters): …`, `fix(deck): …`, `docs: …`, `test: …`, `refactor: …`, `chore: …`, `ci: …`.
- **Versions** : SemVer. Chaque version a son document de périmètre dans `docs/versions/`, rédigé « à venir » au début puis complété en « bilan » à la sortie. Le README est mis à jour à chaque version.
- **Tags et versions GitHub** : créés par le workflow `.github/workflows/versions.yml` à la fusion d'une Pull Request `release/*` ou `hotfix/*` dans `main` (préversion si le numéro de `package.json` contient un tiret). Ni tag ni version à créer à la main ; le workflow se relance depuis l'onglet Actions si une version manque.

## Commandes

Node 22 (`.nvmrc`). Avant chaque commit, tout doit passer :

```bash
npm run lint && npm run format:check && npm run typecheck && npm run coverage && npm run build
```

- `npm run dev` : serveur de développement.
- `npm test` / `npm run test:watch` : tests Vitest ; `npm run coverage` vérifie les seuils (80 %).
- `npm run e2e` : tests de bout en bout Playwright (`e2e/`), sur le build servi sous `/compagnon-cards/`, Scryfall simulé, mode avion compris. Ils tournent dans un second job de la CI.
- `npm run format` : applique Prettier (`docs/cahier-des-charges.md` est exclu : c'est un export).
- TypeScript reste en 6.0 tant que `typescript-eslint` ne prend pas en charge la 7.
- Scryfall n'est pas joignable depuis les sessions Claude : les tests simulent toujours le réseau, avec des données fictives écrites à la main.
