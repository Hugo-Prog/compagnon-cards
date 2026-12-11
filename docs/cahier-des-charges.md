# Cahier des charges — Appli pour joueurs de Magic: The Gathering

9 décembre 2026

> Export du doc en ligne « Cahier des charges — Appli pour joueurs de Magic: The Gathering » (10 décembre 2026). Si le doc change, ré-exporte-le et remplace ce fichier.
>
> **Révision du 11 décembre 2026, décidée par Hugo et faite dans ce fichier** (à reporter dans le doc en ligne avant tout nouvel export) : gestion de la collection réelle, sans aucun prix ; decks recommandés et expliqués dès la v0.3 ; guides pour jouer chaque deck ; nouvel ordre de la feuille de route. Détail dans `docs/versions/v0.3.0.md`.

## Résumé et objectifs

L'application est une PWA gratuite, en français, pour apprendre Magic: The Gathering et s'entraîner au format limité avant de jouer avec ses vraies cartes : encyclopédie du jeu, explorateur d'extensions, collection de ses cartes réelles, decks recommandés et expliqués, ouverture de boosters simulée, construction de deck, guides, puis parties contre une IA. C'est un pur compagnon de jeu : aucune valeur marchande des cartes n'y apparaît. Les données et images des cartes viennent de l'API Scryfall.

Objectifs mesurables :

1.  Comprendre les bases du jeu de zéro grâce à un parcours guidé : types de cartes, tour de jeu, mots-clés.

2.  Ouvrir 6 boosters virtuels d'une extension et construire un deck scellé de 40 cartes valide en moins de 20 minutes, aidé par des conseils.

3.  Tester son deck en solo (main de départ, pioche, courbe), puis contre une IA de niveau facile, moyen ou difficile.

4.  Rester gratuit, sans compte obligatoire, conforme à la Politique des contenus de fans.

5.  Saisir les cartes réellement ouvertes (avant-première, boosters entre amis) et recevoir plusieurs propositions de decks de 40 cartes, avec les raisons de chaque choix et un guide pour les jouer.

Hors périmètre : le jeu en ligne entre joueurs, la cote, le prix et toute valeur marchande des cartes (l'appli ne parle jamais d'argent), et les formats construits compétitifs avancés. La gestion de la collection réelle, d'abord exclue, est dans le périmètre depuis le 11 décembre 2026.

Nom de l'appli et du dépôt : compagnon-cards (affiché « Compagnon Cards »), sans « Magic », « The Gathering » ni logo de Wizards of the Coast. L'appli se présente comme un contenu de fan non officiel.

## Cadre juridique et sources de données

L'appli est un contenu de fan : elle peut afficher les vraies cartes, à condition de rester gratuite, sans paiement ni inscription obligatoire, et de respecter les règles d'usage de Scryfall. Publicité et dons restent permis s'ils ne limitent pas l'accès.

| Source                                                                                             | Usage autorisé                                                  | Condition                                                                                                                                                                        |
|----------------------------------------------------------------------------------------------------|-----------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| [Politique des contenus de fans](https://company.wizards.com/en/legal/fancontentpolicy) de Wizards | Utiliser noms, textes et images des cartes dans un outil de fan | Gratuit ; aucun paiement, inscription, sondage ni téléchargement exigé pour y accéder (la version web reste utilisable sans installer la PWA) ; mention « non officiel » visible |
| [API Scryfall](https://scryfall.com/docs/api) (données)                                            | Alimenter l'appli en cartes, extensions, légalités              | Ne pas simplement republier les données : l'appli doit apporter une valeur ; ne pas utiliser le logo Scryfall ni suggérer un partenariat ; ne pas créer un autre jeu avec        |
| Images Scryfall                                                                                    | Afficher les cartes telles quelles                              | Ni recadrage cachant l'artiste ou le copyright, ni déformation, ni filtre, ni filigrane ; avec art_crop, artiste et copyright affichés ailleurs dans l'écran                     |
| Règles complètes de Magic                                                                          | Les résumer avec nos mots, y renvoyer par un lien               | Pas de copie du document                                                                                                                                                         |
| Moteurs libres Forge et XMage (GPL)                                                                | S'en inspirer pour comprendre                                   | Ne pas copier leur code : la GPL s'imposerait à tout le projet                                                                                                                   |
| Proxies et cartes contrefaites                                                                     | Aucun                                                           | Pas de fonction « imprimer les cartes du deck » avec les images                                                                                                                  |

Mention à afficher (version française déjà utilisée par des sites de fans, à vérifier contre le texte officiel) :

> \[Nom de l'appli\] est un contenu de fan non officiel autorisé dans le cadre de la Politique des contenus de fans. Ni approuvé, ni promu par Wizards. Certaines parties des matériaux utilisés sont la propriété de Wizards of the Coast. ©Wizards of the Coast LLC.

Cartes Universes Beyond (Star Trek, Marvel, Final Fantasy…) : elles portent aussi la propriété intellectuelle d'un tiers. On les affiche uniquement via les images Scryfall, ligne de copyright intacte, sans aucun visuel supplémentaire de la licence dans l'appli.

Licence du dépôt GitHub : code sous MIT ; aucune image ni donnée Scryfall versionnée dans le dépôt (téléchargées par le script au build ou par l'appli).

## Utilisateurs cibles

Le nouveau joueur qui prépare une soirée scellé ou draft entre amis est la priorité : c'est pour lui que l'appli fait gagner le plus de temps et d'argent.

| Persona                                | Situation                                                         | Ce qu'il attend                                                                |
|----------------------------------------|-------------------------------------------------------------------|--------------------------------------------------------------------------------|
| Nouveau joueur                         | N'a jamais joué, va ouvrir ses premiers boosters                  | Comprendre les cartes et le tour de jeu, savoir construire un deck jouable     |
| Joueur occasionnel                     | Joue en soirée scellé ou draft avec des amis, achète ses boosters | Découvrir une extension avant sa sortie ou son achat, s'entraîner à construire |
| Joueur régulier                        | Connaît les règles, veut progresser en limité                     | Simuler beaucoup d'ouvertures, comparer ses decks, tester contre une IA        |
| Organisateur de la soirée (secondaire) | Choisit l'extension pour le groupe                                | Voir les mécaniques et l'ambiance de chaque extension en un coup d'œil         |

## Périmètre fonctionnel

Le MVP couvre le parcours d'une soirée scellé, avec de vraies cartes ou des boosters simulés : apprendre, découvrir l'extension, saisir ou ouvrir 6 boosters, recevoir des decks recommandés, construire 40 cartes, apprendre à jouer son deck, tester sa main. La saisie des cartes réelles et la recommandation sont une même brique pour les cartes possédées en vrai et pour les pools virtuels. Le draft arrive en V2, l'IA adverse en V2 puis V3.

| Module                   | MVP (jusqu'à v1.0)                                                                                                                        | V2                                                                                           | V3                                         |
|--------------------------|-------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------|--------------------------------------------|
| Encyclopédie du jeu      | Couleurs et mana, types de cartes, zones, tour de jeu, combat, pile ; mots-clés ; formats expliqués (scellé, draft, Standard, Commander…) | Tutoriel interactif sur un plateau fictif                                                    | Quiz de règles                             |
| Explorateur d'extensions | Liste des extensions ; galerie filtrable (couleur, rareté, type, coût) ; fiche détaillée d'une carte                                      | Mécaniques et 10 archétypes bicolores par extension, rédigés par nous                        | Comparaison entre extensions               |
| Mes cartes (collection)  | Cartes réelles saisies par lot (avant-première, boosters…) : par numéro de collection, par nom ou dans la galerie ; quantités ; sans aucun prix | Vue de toute la collection, toutes extensions ; decks construits depuis la collection          | —                                          |
| Ouverture de boosters    | Play Boosters de 14 cartes pour les extensions récentes, révélation carte par carte                                                       | Statistiques d'ouverture, anciens formats de boosters                                        | —                                          |
| Scellé                   | 6 boosters ouverts, pool trié, deck de 40 cartes, terrains de base à volonté                                                              | Plusieurs pools sauvegardés et comparés                                                      | —                                          |
| Draft                    | —                                                                                                                                         | Draft à 8 avec 7 bots, 3 boosters chacun                                                     | Bots aux styles différents                 |
| Construction de deck     | Trois decks recommandés et expliqués à partir d'un pool (calcul maison : rôles des cartes, synergies, probabilités) ; éditeur avec recommandations à chaque modification ; courbe de mana, répartition des couleurs, terrains suggérés, alertes | Decks construits (60 cartes, Commander 100) avec légalités ; import / export au format texte | Recommandations affinées par extension     |
| Guides                   | Construire un deck limité pas à pas ; comment jouer chaque deck proposé ; rappel du tour de jeu ; conseils contextuels pendant la construction | Guides par format (Standard, Commander)                                                      | —                                          |
| Test en solo             | Main de départ, mulligan, pioche des premiers tours                                                                                       | Jouer les premiers tours seul (terrains, sorts)                                              | —                                          |
| IA adverse               | —                                                                                                                                         | Moteur de règles simplifié sur une extension, IA facile                                      | IA moyenne et difficile, autres extensions |
| Sauvegarde               | Pools et decks en local, export JSON et liste texte                                                                                       | —                                                                                            | Synchronisation optionnelle                |
| Langues                  | Interface en français ; cartes en français quand Scryfall a l'impression française, sinon en anglais                                      | Interface en anglais                                                                         | —                                          |

## User stories du MVP

Dix-sept stories couvrent le MVP (US-14 à US-17 ajoutées le 11 décembre 2026) ; chacune est terminée quand ses critères passent en test automatisé.

| ID    | En tant que joueur, je veux…                                  | Critères d'acceptation                                                                                                 |
|-------|---------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------|
| US-01 | comprendre le tour de jeu avant ma première partie            | Phases et étapes décrites dans l'ordre, chacune avec un exemple ; lisible sur téléphone sans zoom                      |
| US-02 | savoir ce que veut dire un mot-clé lu sur une carte           | Toucher le mot-clé dans la fiche de la carte ouvre sa définition                                                       |
| US-03 | parcourir les extensions                                      | Liste triée par date avec symbole, code et nombre de cartes ; recherche par nom                                        |
| US-04 | filtrer les cartes d'une extension                            | Filtres couleur, rareté, type, coût de mana combinables ; nombre de résultats ; images chargées au défilement          |
| US-05 | ouvrir un booster virtuel                                     | 14 cartes conformes à la structure du Play Booster de l'extension ; une rare ou mythique garantie ; une carte foil     |
| US-06 | lancer une session de scellé                                  | 6 boosters ouverts d'un coup ; pool trié par couleur puis coût ; pool sauvegardé automatiquement                       |
| US-07 | construire mon deck depuis mon pool                           | Glisser ou toucher pour ajouter et retirer ; compteur de cartes ; terrains de base ajoutés sans limite                 |
| US-08 | voir la courbe de mana et les couleurs de mon deck            | Histogramme par coût, répartition par couleur, nombre de créatures et de sorts mis à jour en direct                    |
| US-09 | être aidé pour les terrains                                   | Proposition de 17 terrains répartis selon les symboles de mana du deck, modifiable                                     |
| US-10 | savoir si mon deck est valide                                 | Alerte sous 40 cartes ; avertissement au-delà de 2 couleurs principales ou si la courbe est trop haute                 |
| US-11 | tester ma main de départ                                      | 7 cartes tirées au hasard ; mulligan à la londonienne (repiocher 7, en remettre N dessous) ; pioche des tours suivants |
| US-12 | exporter mon deck                                             | Liste texte « quantité nom » copiable ; JSON complet réimportable                                                      |
| US-13 | utiliser l'appli sans réseau après avoir choisi une extension | Données et images de l'extension téléchargées à la demande et gardées en cache                                         |
| US-14 | saisir les cartes que j'ai réellement ouvertes                | Saisie par numéro de collection avec aperçu, par nom ou dans la galerie ; quantités modifiables ; lots nommés ; aucun prix |
| US-15 | recevoir des propositions de decks à partir de mes cartes      | Trois decks de 40 cartes différents, terrains répartis, courbe, raisons du deck et de chaque carte, cartes fortes écartées expliquées |
| US-16 | savoir comment jouer le deck proposé                           | Plan de jeu, mulligan, cartes clés et pièges courants, en français simple, accessible depuis le deck                   |
| US-17 | être conseillé à chaque modification de mon deck               | Après chaque ajout ou retrait : effet sur la note, la courbe, les probabilités de mana, et meilleure alternative dans la réserve |

## Règles métier

Le simulateur d'ouverture lit un profil de composition par extension ; tout le reste (scellé, draft, construction) s'appuie sur des règles fixes, codées en fonctions pures et testées.

**Composition d'un Play Booster** (structure générale depuis 2024, à ajuster par extension) :

| Emplacement | Contenu                                                                            |
|-------------|------------------------------------------------------------------------------------|
| 1 à 6       | Communes                                                                           |
| 7           | Commune, parfois remplacée par une carte spéciale selon l'extension                |
| 8 à 10      | Inhabituelles                                                                      |
| 11          | Rare ou mythique                                                                   |
| 12          | Terrain (de base ou terrain commun selon l'extension), foil dans 20 % des boosters |
| 13          | Carte de n'importe quelle rareté, non foil                                         |
| 14          | Carte foil de n'importe quelle rareté                                              |
| \+ 1        | Jeton, carte d'art ou publicité : non jouable, exclue du draft                     |

Les taux exacts (mythiques, cartes spéciales, rareté des emplacements libres) varient selon l'extension et ne sont pas tous publiés. Chaque extension a donc un fichier booster-profiles/\<code\>.json alimenté par la fiche officielle de composition de Wizards quand elle existe ([exemple Final Fantasy](https://media.wizards.com/2025/wpn/marketing_materials/fin/fin_booster_breakdown_en.pdf)), et l'appli affiche « simulation approximative ». Une carte n'entre dans un booster que si son champ Scryfall booster vaut true. Sources : [mtg.wiki](https://mtg.wiki/page/Play_Booster), [Draftsim](https://draftsim.com/mtg-play-booster/).

**Scellé** : 6 Play Boosters ouverts ; deck d'au moins 40 cartes tirées du pool, plus autant de terrains de base que voulu ; le reste du pool forme la réserve.

**Draft (V2)** : 8 joueurs, 3 boosters chacun ; on prend une carte et on passe le reste, à gauche, puis à droite, puis à gauche ; 14 choix par booster.

**Repères de construction en limité** (conseils, jamais bloquants) :

- 17 terrains pour 40 cartes, 16 si la courbe est très basse ;

- 15 à 17 créatures ;

- 2 couleurs principales, une 3e seulement avec des sources de mana dédiées ;

- peu de cartes à 5 manas ou plus.

**Répartition des terrains suggérée** : pour chaque couleur, la part de ses symboles de mana parmi les sorts du deck, multipliée par le nombre de terrains, arrondie ; une couleur présente reçoit au moins 1 terrain.

**Test de main** : 7 cartes ; mulligan à la londonienne (on remélange, on repioche 7 cartes, on en place une sous la bibliothèque par mulligan déjà pris) ; 20 points de vie au départ pour l'IA à venir.

**Données Scryfall** : télécharger par extension, au plus 10 requêtes par seconde (50 à 100 ms entre deux appels), en-têtes User-Agent et Accept obligatoires, données gardées en cache au moins 24 h ; pour un usage hors prix, une mise à jour hebdomadaire ou à chaque sortie d'extension suffit ([documentation](https://scryfall.com/docs/api)).

## IA adverse : approche par paliers

L'IA arrive en V2, sur une seule extension et un sous-ensemble de règles. Les moteurs libres Forge et XMage montrent qu'un moteur complet prend des années à une communauté entière ; on vise donc un moteur réduit mais juste, puis on élargit.

Périmètre du moteur V2 :

- Une extension pilote. Foundations (FDN), pensée pour les débutants, est un bon candidat ; une extension Universes Beyond comme Star Trek viendrait ensuite.

- Créatures, terrains, éphémères et rituels aux effets courants : dégâts, pioche, destruction, bonus de force.

- Mots-clés simples : vol, piétinement, contact mortel, vigilance, initiative, défenseur, lien de vie, célérité, portée.

- Pile simplifiée : une réponse possible par sort au début.

- Toute carte hors de ce périmètre est marquée « non prise en charge » et exclue des decks de l'IA.

Cartes en données : chaque carte prise en charge reçoit un script JSON décrivant ses effets. Un script d'outillage propose ces scripts à partir du texte Oracle (motifs fréquents) ; chaque script est relu et couvert par un test.

| Niveau    | Comportement                                                                                               | Technique                                                                          |
|-----------|------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------|
| Facile    | Joue un terrain, lance le sort le plus cher possible, attaque quand il ne perd pas sa créature             | Règles fixes                                                                       |
| Moyen     | Évalue la table (forces en présence, PV, cartes en main) avant d'attaquer, de bloquer ou de lancer un sort | Fonction d'évaluation + simulation d'un tour                                       |
| Difficile | Anticipe plusieurs tours et les réponses possibles                                                         | Recherche Monte Carlo avec tirage des cartes cachées, budget de temps par décision |

Architecture du moteur :

- État de partie immuable et fonction appliquer(état, action) → état, avec génération des actions légales.

- Hasard piloté par une graine : toute partie se rejoue à l'identique, en test comme en débogage.

- Moteur et IA dans un Web Worker, pour garder l'interface fluide pendant que l'IA réfléchit.

- Des parties IA contre IA en lot servent de tests de non-régression.

## Exigences non fonctionnelles

La contrainte propre à cette appli, ce sont les images : des centaines de cartes par extension, à afficher vite sur téléphone et à garder hors ligne sans saturer le stockage.

| Catégorie            | Exigence                                                                          | Mesure                                                       |
|----------------------|-----------------------------------------------------------------------------------|--------------------------------------------------------------|
| Plateforme           | PWA installable, mais entièrement utilisable dans le navigateur sans installation | Affichage correct de 360 px à 1 440 px de large              |
| Images               | Miniatures small dans les grilles, normal en détail ; chargement au défilement    | Galerie de 300 cartes fluide sur un téléphone moyen de gamme |
| Hors ligne           | Une extension téléchargée à la demande reste disponible sans réseau               | Scellé complet réussi en mode avion                          |
| Stockage             | Cache d'images plafonné et vidable par extension                                  | Taille occupée affichée dans les réglages                    |
| Respect de Scryfall  | Au plus 10 requêtes par seconde, en-têtes requis, cache d'au moins 24 h           | File d'attente de requêtes testée                            |
| Performance          | Ouverture d'un booster sans attente visible                                       | \< 300 ms entre l'appui et la première carte                 |
| Fiabilité            | Pools et decks sauvegardés automatiquement                                        | Aucune perte après fermeture brutale                         |
| Données personnelles | Ni compte obligatoire, ni pistage                                                 | Seuls appels réseau : Scryfall et les fichiers de l'appli    |
| Accessibilité        | WCAG 2.1 niveau AA ; texte de la carte lisible sans l'image                       | Nom, coût, type et texte disponibles en texte                |
| Sécurité             | Politique CSP stricte ; aucune bibliothèque chargée depuis un CDN                 | Imports validés par schéma                                   |
| Qualité              | TypeScript strict, ESLint, Prettier                                               | Couverture ≥ 80 % sur les règles et le simulateur            |
| Coût                 | Hébergement gratuit                                                               | GitHub Pages ou équivalent                                   |

## Architecture technique proposée

Une PWA React + TypeScript sans serveur, comme l'appli D&D et le Cockpit. Toutes les requêtes vers Scryfall passent par un seul module, qui respecte le débit autorisé et remplit le stockage local et le cache d'images.

![architecture · interface, règles, données, et un seul point d'accès à Scryfall](images/architecture.png)

Les règles (composition des boosters, validité du deck, mulligan) ne dépendent ni de l'interface ni du réseau : elles se testent seules, avec un hasard piloté par une graine. Le moteur de partie de la V2 tournera dans un Web Worker.

| Besoin                   | Choix                                                         | Raison                                                       |
|--------------------------|---------------------------------------------------------------|--------------------------------------------------------------|
| Interface                | React + TypeScript strict + Vite                              | Stack déjà maîtrisée                                         |
| PWA et images hors ligne | vite-plugin-pwa (Workbox), cache des images « cache d'abord » | Une extension consultée reste disponible sans réseau         |
| État                     | Zustand                                                       | Simple et testable                                           |
| Stockage                 | Dexie (IndexedDB)                                             | Milliers de cartes, requêtes par extension                   |
| Validation               | zod                                                           | Réponses Scryfall, profils de boosters et imports vérifiés   |
| Glisser-déposer          | dnd-kit                                                       | Construction de deck au doigt et à la souris                 |
| Graphiques               | SVG maison                                                    | Courbe de mana légère, sans bibliothèque lourde              |
| Tests                    | Vitest + Testing Library, Playwright                          | Simulateur couvert, parcours scellé de bout en bout          |
| CI/CD                    | GitHub Actions                                                | Lint, tests et build sur chaque PR ; déploiement depuis main |

Arborescence de départ :

```text
src/
  rules/        boosters, deck, mulligan (fonctions pures + tests)
  scryfall/     client, file d'attente, schémas zod
  store/        stores Zustand
  db/           Dexie : tables, migrations
  features/     encyclopedia/, sets/, boosters/, sealed/, deckbuilder/, guides/
  ui/           composants partagés
  i18n/         fichiers de langue
content/        guides et textes rédigés par nous (Markdown)
booster-profiles/  composition par extension (JSON)
```

## Modèle de données

On ne garde de Scryfall que les champs utiles, dans IndexedDB ; les images restent dans le cache du service worker. Pools et decks ne stockent que des identifiants de cartes, jamais de copie des données.

- IndexedDB (Dexie) : tables sets, cards, pools (lots de cartes réelles ou virtuelles), decks.

- Cache Storage : images des cartes, par extension.

- Fichiers versionnés dans le dépôt : profils de boosters, guides et textes rédigés par nous, scripts de cartes (V2).

```ts
type Color = 'W' | 'U' | 'B' | 'R' | 'G';
type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic' | 'special' | 'bonus';

interface SetInfo {
  code: string; name: string; releasedAt: string;
  setType: string; cardCount: number; iconSvgUri: string;
  hasBoosterProfile: boolean;
}

interface Card { // sous-ensemble d'une carte Scryfall
  id: string; oracleId: string;
  set: string; collectorNumber: string; lang: string;
  name: string; printedName?: string;
  manaCost?: string; cmc: number;
  colors: Color[]; colorIdentity: Color[];
  typeLine: string; printedTypeLine?: string;
  oracleText?: string; printedText?: string;
  power?: string; toughness?: string; loyalty?: string;
  keywords: string[]; rarity: Rarity;
  booster: boolean; // présente dans les boosters
  artist?: string;
  imageUris?: { small: string; normal: string; artCrop: string };
  faces?: { name: string; manaCost?: string; typeLine: string; oracleText?: string;
            imageUris?: { small: string; normal: string } }[];
  legalities: Record<string, 'legal' | 'not_legal' | 'restricted' | 'banned'>;
}

interface BoosterProfile {
  set: string; version: number; source: string; // URL de la fiche officielle
  slots: { label: string; count: number;
           options: { weight: number; rarity?: Rarity[]; foil?: boolean;
                      filter?: string }[] }[];
}

interface Pool { // lot de cartes : ouvertes en vrai, ou simulées
  schemaVersion: 1;
  id: string; name: string; set: string;
  origin: 'real' | 'virtual'; mode: 'sealed' | 'draft' | 'collection';
  cards: { cardId: string; qty: number }[]; // identifiants seulement, jamais de prix
  seed: string; // rejoue l'ouverture à l'identique
  boosters: string[][]; // ids de cartes
  createdAt: string;
}

interface Deck {
  schemaVersion: 1;
  id: string; name: string; poolId?: string;
  format: 'limited' | 'standard' | 'commander';
  main: { cardId: string; qty: number }[];
  sideboard: { cardId: string; qty: number }[];
  basics: Record<Color, number>;
  notes?: string; updatedAt: string;
}
```

## Organisation du projet

Le projet suit Gitflow (Atlassian), Conventional Commits et le versionnage sémantique, comme le Cockpit. Chaque version a son document de périmètre dans docs/versions/ : rédigé « à venir » au début, complété en « bilan » à la sortie.

![Gitflow · cycle d'une fonctionnalité, d'une version et d'un correctif](images/gitflow.png)

On ne code jamais directement sur main ni sur develop : tout passe par une branche feature, release ou hotfix, puis par une Pull Request dont la CI doit être verte.

Conventions :

- Branches : feature/simulateur-boosters, release/0.1.0, hotfix/0.1.1.

- Commits : feat(boosters): ouverture d'un Play Booster, fix(deck): …, docs: …, test: …, refactor: …, chore: …, ci: ….

- Protection des branches main et develop sur GitHub (PR obligatoire, CI verte), selon ce que permet ton offre GitHub pour un dépôt privé.

**1. Démarrer le dépôt** (créer d'abord sur GitHub un dépôt vide, sans README) :

```bash
npm create vite@latest compagnon-cards -- --template react-ts
cd compagnon-cards
npm install
git init -b main
git add .
git commit -m "chore: initialisation du projet Vite React TypeScript"
git remote add origin https://github.com/Hugo-Prog/compagnon-cards.git
git push -u origin main
git switch -c develop
git push -u origin develop
```

**2. Développer une fonctionnalité :**

```bash
git switch develop
git pull
git switch -c feature/simulateur-boosters
# … travail, puis autant de commits que nécessaire :
git add .
git commit -m "feat(boosters): ouverture d'un Play Booster"
git push -u origin feature/simulateur-boosters
# Sur GitHub : Pull Request feature/simulateur-boosters vers develop, CI verte, puis fusion
git switch develop
git pull
git branch -d feature/simulateur-boosters
```

**3. Sortir une version :**

```bash
git switch develop
git pull
git switch -c release/0.1.0
npm version 0.1.0 --no-git-tag-version
# Compléter docs/versions/v0.1.0.md (bilan) et le README
git commit -am "chore(release): 0.1.0"
git push -u origin release/0.1.0
# Sur GitHub : Pull Request release/0.1.0 vers main, puis fusion
git switch main
git pull
git tag -a v0.1.0 -m "v0.1.0"
git push origin v0.1.0
git switch develop
git merge --no-ff release/0.1.0
git push
git branch -d release/0.1.0
```

**4. Corriger en urgence la production :**

```bash
git switch main
git pull
git switch -c hotfix/0.1.1
# … correctif
git commit -am "fix(deck): le compteur ignorait les terrains de base"
npm version 0.1.1 --no-git-tag-version
git commit -am "chore(release): 0.1.1"
git push -u origin hotfix/0.1.1
# Sur GitHub : Pull Request hotfix/0.1.1 vers main, puis fusion
git switch main
git pull
git tag -a v0.1.1 -m "v0.1.1"
git push origin v0.1.1
git switch develop
git merge --no-ff hotfix/0.1.1
git push
git branch -d hotfix/0.1.1
```

## Feuille de route

Le MVP sort en sept versions courtes, sans date imposée : chaque version est livrable seule. L'accès aux données et le hors ligne passent en premier, parce que tous les écrans en dépendent.

![feuille de route · 7 versions jusqu'au MVP, 2 jalons](images/feuille-de-route.png)

La v1.0 ne sort qu'après une soirée scellé réelle préparée avec l'appli ; l'IA ne démarre qu'une fois le MVP stable.

**Révision du 11 décembre 2026** (le schéma ci-dessus est antérieur) : après la v0.1 (socle) et la v0.2 (explorateur d'extensions), l'ordre devient :

1. v0.3 : mes cartes et decks recommandés, avec le guide pour construire et le guide pour jouer chaque deck ;
2. éditeur de deck avec recommandations à chaque modification, test de main ;
3. ouverture de boosters simulée et scellé virtuel, qui réutilisent la saisie, la recommandation et l'éditeur ;
4. encyclopédie, export, finitions jusqu'à la v1.0.

## Risques et parades

Le risque majeur est l'IA adverse : sans périmètre ferme, elle peut absorber tout le projet. C'est pour cela qu'elle n'entre pas dans le MVP.

| Risque                                                     | Impact | Parade                                                                                                       |
|------------------------------------------------------------|--------|--------------------------------------------------------------------------------------------------------------|
| Moteur de règles et IA sans fin                            | Fort   | Une extension pilote, liste fermée de mécaniques, cartes hors périmètre exclues                              |
| Composition des boosters inexacte                          | Moyen  | Profil par extension sourcé, mention « simulation approximative », profils corrigeables sans toucher au code |
| Changement ou indisponibilité de l'API Scryfall            | Moyen  | Couche d'accès isolée, données en cache, appli utilisable avec les extensions déjà téléchargées              |
| Non-respect des règles Scryfall ou de la politique de fans | Fort   | Checklist de conformité revue à chaque version ; aucune image retouchée                                      |
| Cartes absentes en français                                | Faible | Bascule automatique sur l'anglais, signalée dans l'interface                                                 |
| Stockage saturé par les images                             | Moyen  | Cache plafonné, vidage par extension                                                                         |
| Charge à mener deux projets en même temps                  | Moyen  | Une session Claude par projet, versions courtes, un document de périmètre par version                        |

## Questions ouvertes

Ces décisions ne bloquent pas le démarrage, mais doivent être tranchées avant la version indiquée.

- [x] Nom de l'appli : compagnon-cards, décidé le 10 décembre 2026

- [ ] Extensions prises en charge au lancement : les plus récentes uniquement, ou une sélection (Foundations, Star Trek…) ? (avant l'ouverture de boosters simulée)

- [x] Collection réelle : oui, sans aucun prix ; notes des cartes calculées par nous plutôt que reprises de sites externes, décidé le 11 décembre 2026

- [ ] Faut-il rédiger nous-mêmes les archétypes de chaque extension, ou se limiter aux mécaniques ? (avant V2)

- [ ] Extension pilote pour l'IA : Foundations, ou une autre plus parlante pour ta table ? (avant V2)

- [ ] Dépôt public dès le départ, ou privé jusqu'à la v1.0 ?

- [ ] Accepter les dons (autorisés par la politique de fans) une fois l'appli publique ?

## Brief de démarrage pour une session Claude

Pour lancer la session dédiée : exporter ce document en Markdown, le joindre au premier message, puis coller le texte ci-dessous.

```markdown
Je démarre un projet perso : une PWA gratuite en français pour apprendre Magic: The Gathering
et s'entraîner au format limité (encyclopédie du jeu, explorateur d'extensions, ouverture de
boosters simulée, scellé et construction de deck de 40 cartes, guides ; IA adverse en V2).
Le cahier des charges complet est joint : c'est la référence, ne t'en écarte pas sans me le dire.

Qui je suis : ancien développeur web (React, PHP/Symfony), aujourd'hui chef de projet.
Je ne suis pas encore à l'aise avec Git et la CI/CD : donne-moi à chaque étape les commandes
exactes (branches, commits, merges) et un schéma Gitflow quand on change de branche.

Décisions déjà prises :
- Stack : React + TypeScript + Vite, PWA (vite-plugin-pwa), Zustand, Dexie (IndexedDB),
  zod, Vitest + Playwright, GitHub Actions, GitHub Pages.
- Données : API Scryfall uniquement (max 10 requêtes/s, en-têtes User-Agent et Accept,
  cache ≥ 24 h), images affichées sans aucune retouche, aucune donnée Scryfall dans le dépôt.
- Cadre : Politique des contenus de fans de Wizards (gratuit, sans compte obligatoire,
  mention « contenu de fan non officiel »), pas de « Magic » dans le nom, pas d'impression
  de cartes, pas de code copié de Forge ou XMage (GPL).
- Méthode : Gitflow (main, develop, feature/*, release/*, hotfix/*), Conventional Commits,
  versionnage sémantique, un document de périmètre par version (à venir puis bilan),
  README mis à jour à chaque version.
- Architecture : règles (boosters, construction, mulligan) en fonctions pures testées,
  hasard piloté par une graine, couche d'accès Scryfall isolée.

Première tâche : propose-moi le périmètre de la v0.1 (initialisation du projet, couche
Scryfall avec file d'attente et cache, liste des extensions), puis donne-moi les commandes
exactes pour créer le dépôt et la branche develop.
```
