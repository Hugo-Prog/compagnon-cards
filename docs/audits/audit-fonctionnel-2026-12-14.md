# Audit fonctionnel de Compagnon Cards (v0.3.0) : 14 décembre 2026

## Cadre

- **Version auditée** : commit `27646c4` (« chore: retour de main (0.3.0) dans develop »), construit avec `BASE_PATH=/compagnon-cards/` et servi par `vite preview` sur le port 4174.
- **Version figée** : l'audit a été rejoué sur une copie du commit `27646c4`, pour ne pas être gêné par le travail en cours sur la nouvelle charte.
- **Appareils** : `devices['Pixel 7']` (412×839, tactile) et PC 1440×900, Chromium de Playwright.
- **Scryfall** : simulé avec `context.route` (`audit/mock.cjs`), uniquement des données fictives écrites à la main : `aaa` (8 cartes), `bbb` (60) + bonus `bbx` (2) + invités `inv` (3), comme dans `e2e/scryfall-simule.ts`, plus `ccc` « Cendres Rouges » (30 cartes rouges, une carte recto verso n° 31 de type `transform`, une carte n° 250) et `ddd` « Désert Maigre » (12 cartes blanc-bleu).
- **Outils** : scripts Playwright de l'audit (parcours complet sur les deux appareils, cas limites, mode avion, captures, temps de calcul avec CPU ralenti, focus clavier) et axe-core 4 (WCAG 2.2 AA). Ces scripts et les captures citées ci-dessous (`audit/shots/…`) sont restés hors du dépôt.

## Synthèse

| Gravité    | Nombre |
| ---------- | ------ |
| Bloquant   | 0      |
| Important  | 6      |
| Mineur     | 14     |
| Suggestion | 6      |

Aucune erreur JavaScript (`pageerror`) ni `console.error` applicative sur l'ensemble des parcours. Les seules erreurs de console sont les réponses 500 et les coupures réseau simulées. Aucun débordement horizontal sur téléphone, quel que soit l'écran. axe-core ne relève aucun défaut de contraste. Le parcours principal (lot de 51 cartes, extension complémentaire, trois decks, échange, deck gardé, mode avion) fonctionne sur téléphone comme sur PC.

---

## Suivi des corrections

Corrigé dans la branche `feature/corrections-audit` (15 décembre 2026) :

| Constat | Correction                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1      | La proposition dit « Proposition introuvable » quand il ne reste aucune carte.                                                                                  |
| I2      | La fiche d'une carte affiche l'erreur réseau avec « Réessayer » (composant `CardsLoadError`, partagé avec la galerie et l'écran d'un lot).                      |
| I3      | L'évaluation lit la force et l'endurance du recto des cartes recto verso.                                                                                       |
| I4      | Le panneau d'une carte garde le focus (Tab tourne à l'intérieur) et bloque le défilement de la page.                                                            |
| I5      | Sans extension en cours, « Mes cartes » et « Decks » ouvrent la liste avec une explication, l'onglet reste actif et chaque extension mène à la rubrique voulue. |
| I6      | Raccourci « Decks proposés → » à côté du titre « Contenu du lot » (téléphone).                                                                                  |
| M1      | Le panneau prend le focus sans défiler : le nom de la carte reste en vue.                                                                                       |
| M2      | En partie : si le focus sort du panneau, Tab l'y ramène. Le message « Carte retirée » reste à faire.                                                            |
| M3      | « Réessayer » sur l'écran d'un lot (l'écran Decks reste à faire).                                                                                               |
| M6      | « ta seule carte », « La carte ».                                                                                                                               |
| M8      | « Annuler » et Échap pour renommer un lot ou un deck.                                                                                                           |
| M11     | Liens de retour : 24 px de haut au moins.                                                                                                                       |

Corrigé ensuite dans la branche `feature/audit-mineurs` (17 décembre 2026) :

| Constat | Correction                                                                                                        |
| ------- | ----------------------------------------------------------------------------------------------------------------- |
| M2      | Retirer le dernier exemplaire d'une carte affiche « Retirée du lot : … » avec « Annuler », qui prend le focus.    |
| M3      | « Réessayer » aussi sur l'écran Decks.                                                                            |
| M4      | Hors ligne, le message dit que l'extension n'a pas encore été ouverte sur l'appareil.                             |
| M5      | Moins de trois propositions : une phrase explique pourquoi.                                                       |
| M7      | La simulation trie les cartes avant de les mélanger : la proposition et le deck gardé donnent les mêmes chiffres. |
| M9      | La recherche par nom dit quand elle ne trouve rien.                                                               |
| M10     | Un lot importé deux fois prend le nom « Nom (2) ».                                                                |
| M11     | Sur téléphone, pastilles et liens isolés font 44 px de haut.                                                      |
| M12     | Le titre d'une carte en anglais se lit « …, en anglais ».                                                         |
| M13     | Le nom du bouton d'ajout reprend le texte visible (« (EN) », « déjà ×2 »).                                        |
| M14     | Une extension inconnue affiche « Extension inconnue », sans création de lot.                                      |
| S1      | Les cartes bonus viennent après celles de l'extension principale.                                                 |
| S2      | « MAR 12 » tapé sans l'extension dans le lot propose « Ajouter Marvel Universe au lot ».                          |
| S3      | « Effacer les filtres » n'apparaît qu'avec un filtre actif.                                                       |
| S6      | « Garder ce deck » remplace la proposition dans l'historique.                                                     |

Enfin, dans la branche `feature/suggestions-audit` (19 décembre 2026) :

| Constat | Correction                                                                                                                                                                                                                                                                                                                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S4      | Le calcul des propositions démarre juste après l'affichage (`afterNextPaint`), et l'analyseur des échanges n'est construit qu'à sa première utilisation. Mesuré sur un téléphone simulé : sans ralentissement, « Calcul en cours » est peint vers 30 ms et les decks arrivent vers 70 ms (avant : peints ensemble) ; processeur ralenti 4 fois, le titre arrive en 30 à 40 ms (avant : jusqu'à 110 ms). |
| S5      | « Annuler » aussi après un ajout par le nom et dans la galerie en mode ajout.                                                                                                                                                                                                                                                                                                                           |

Tous les constats et toutes les suggestions de l'audit sont traités.

---

## Bloquant

Aucun point bloquant observé.

---

## Important

### I1. Proposition de deck : « Calcul des decks en cours… » sans fin quand l'extension n'a plus de cartes

- **Écran** : proposition de deck (`#/extensions/:code/decks/proposition/:id`).
- **Étapes** : créer un lot dans `bbb`, ouvrir une proposition, puis supprimer le lot (ou n'avoir aucun lot dans l'extension) ; revenir sur l'adresse de la proposition par le bouton retour, un favori ou un lien. Vérifié aussi en ouvrant directement `#/extensions/bbb/decks/proposition/XYZ` sans lot.
- **Constaté** : « Calcul des decks en cours… » reste affiché (encore après 8 s), sans lien ni explication.
- **Attendu** : « Proposition introuvable » ou « Aucune carte saisie pour cette extension », avec un lien vers Mes cartes.
- **Cause probable** : `src/presentation/decks/DeckPages.tsx`, `ProposalPage`. `useProposals(…, ready && reserve.length > 0)` renvoie `null` quand la réserve est vide, et `null` est affiché comme « calcul en cours ».

### I2. Fiche d'une carte : « Carte introuvable » quand Scryfall est en panne

- **Écran** : fiche d'une carte (`#/extensions/ccc/cartes/3`), en lien profond ou après rechargement.
- **Étapes** : Scryfall répond 500 (ou pas de réseau) et les cartes ne sont pas en cache ; ouvrir l'adresse d'une fiche.
- **Constaté** : « Carte introuvable. Cette extension n'a pas de carte numéro « 3 ». » La carte existe pourtant. Le message accuse le numéro et ne propose pas de réessayer. Capture : `audit/shots/s-500-fiche.png`.
- **Attendu** : le même message que la galerie (« Impossible de charger les cartes… Vérifie ta connexion » + « Réessayer »).
- **Cause probable** : `src/presentation/cards/CardPage.tsx`. `entry.status === 'error'` n'est pas traité : on tombe dans la branche `!card`.

### I3. Cartes recto verso notées « Faible en limité : corps 0/0 pour 2 »

- **Écran** : fiche d'une carte dans le lot ou le deck (et donc la recommandation).
- **Étapes** : saisir la carte fictive `ccc` n° 31 (`layout: transform`, force et endurance sur chaque face, comme le renvoie Scryfall pour ces cartes), puis ouvrir sa fiche dans le lot.
- **Constaté** : rôle « Faible en limité », raison « Corps faible pour son coût (0/0 pour 2) ». La face avant est une 2/2 avec piétinement. Capture : `audit/shots/s-lot-recto-verso-fiche.png`.
- **Attendu** : la force et l'endurance de la face avant (et le coût de la face avant).
- **Cause probable** : `src/domain/recommendation/card-evaluation.ts` (vers la ligne 223), qui lit `card.power` et `card.toughness`. Ces valeurs sont `undefined` au niveau de la carte pour un recto verso (`src/infrastructure/scryfall/mappers.ts`, ligne 74 ; seules les faces en ont, ligne 39). Toutes les créatures recto verso, ou les cartes dont les statistiques ne sont que sur les faces, sont donc sous-notées, et la recommandation les écarte.

### I4. Fiche en panneau : le focus n'est pas retenu dans le panneau et la page dessous défile

- **Écrans** : lot, proposition et deck gardé (panneau `CardSheet`, `role="dialog" aria-modal="true"`).
- **Étapes (PC)** : ouvrir une tuile au clavier (Entrée), puis appuyer sur Tab.
- **Constaté** : dès le premier Tab, le focus sort du panneau vers la page derrière (12 Tab sur 12 hors du panneau, `audit/vues.json`). Sur téléphone, la molette ou le geste fait défiler la page sous le panneau (`scrollY` passe de 633 à 1233, `body` en `overflow: visible`).
- **Attendu** : un panneau modal garde le focus (Tab boucle de « Fermer » au premier élément) et bloque le défilement de la page dessous, ou alors il ne se déclare pas `aria-modal`.
- **Cause probable** : `src/presentation/cards/CardSheet.tsx` (aucun piège à focus ; on pourrait utiliser `<dialog>` avec `showModal()` ou l'attribut `inert` sur le reste).

### I5. Onglets « Mes cartes » et « Decks » sans effet au premier lancement

- **Écran** : barre d'onglets (téléphone) et colonne (PC).
- **Étapes** : nouvel appareil, sans lot ni extension ouverte ; ouvrir Guides, puis toucher « Mes cartes » ou « Decks ».
- **Constaté** : l'appli affiche la liste des extensions, et l'onglet actif devient « Extensions ». Rien n'explique qu'il faut d'abord choisir une extension : l'onglet semble cassé.
- **Attendu** : un écran « Mes cartes » général (même vide), ou au moins un message en haut de la liste : « Choisis d'abord une extension pour saisir tes cartes ».
- **Cause probable** : `src/presentation/app/Layout.tsx`, `MainNav` (`to: setCode ? … : '/'`).

### I6. Téléphone : après la saisie, « Voir les decks proposés » est tout en bas, après toutes les tuiles

- **Écran** : écran d'un lot, sur téléphone.
- **Étapes** : saisir un lot de 51 cartes.
- **Constaté** : le bouton « Voir les decks proposés » est à 4 925 px sur une page de 5 575 px (écran de 839 px), soit environ 6 écrans de tuiles à faire défiler. Les boutons Exporter et Supprimer sont au même endroit. C'est l'action principale du parcours (étape 4 du parcours visé). Captures : `audit/shots/tel-07-lot-51.png` (page entière), `audit/shots/v-tel-lot-haut.png`.
- **Attendu** : un accès visible sans défiler, par exemple un bouton à côté du titre « Contenu du lot : 51 cartes » ou dans le panneau « Ajouter des cartes ». On peut aussi faire passer « Prêt à construire » avant les tuiles sur téléphone.
- **Cause probable** : `src/presentation/collection/PoolPage.tsx` (`pool__aside` placé après `pool__main`) et la mise en page de `styles.css` sur téléphone.

---

## Mineur

### M1. Le panneau d'une carte s'ouvre un peu défilé : le nom de la carte est coupé

- **Écran** : proposition de deck (panneau avec les échanges), sur téléphone.
- **Étapes** : toucher une tuile du deck.
- **Constaté** : le focus va sur « Fermer », en bas du panneau. Le panneau s'ouvre donc défilé (`scrollTop` à 30) et le haut du titre est masqué. Capture : `audit/shots/v-tel-proposition-fiche.png`.
- **Attendu** : le panneau s'ouvre en haut, et on donne le focus au titre ou au panneau sans faire défiler (`focus({ preventScroll: true })`).
- **Cause probable** : `src/presentation/cards/CardSheet.tsx`, `closeButton.current?.focus()`.

### M2. Focus perdu quand la quantité passe à 0 dans le panneau

- **Écran** : écran d'un lot.
- **Étapes** : ouvrir le panneau d'une carte présente en 1 exemplaire, puis toucher « − ».
- **Constaté** : la carte quitte le lot et le panneau se ferme, mais le focus tombe sur `body`. La tuile qui l'avait ouvert n'existe plus, et aucun message ne confirme le retrait.
- **Attendu** : focus sur le titre « Contenu du lot » ou sur la tuile voisine, et un message « Carte retirée » avec « Annuler » (comme pour la saisie par numéro).
- **Cause probable** : `src/presentation/collection/PoolPage.tsx` (`PoolContents`, `QuantityControls`), `CardSheet.tsx` (`opener?.focus()`).

### M3. Pas de « Réessayer » sur l'écran d'un lot ni sur Decks quand Scryfall est en panne

- **Écrans** : lot (`audit/shots/s-500-lot.png`) et Decks.
- **Constaté** : « Impossible de charger les cartes… Vérifie ta connexion, puis réessaie », sans bouton, alors que la galerie en a un.
- **Attendu** : le même bouton « Réessayer » que dans `GalleryPage.tsx`.
- **Cause probable** : `src/presentation/collection/PoolPage.tsx`, `src/presentation/decks/DecksPage.tsx`.

### M4. Mode avion, extension jamais ouverte : le message parle de connexion

- **Étapes** : mode avion (service worker actif), ouvrir `Cendres Rouges`, jamais visitée.
- **Constaté** : « Impossible de charger les cartes de cette extension. Vérifie ta connexion, puis réessaie. » Capture : `audit/shots/avion-galerie-ccc-jamais-ouverte.png`.
- **Attendu** : un message plus juste : « Tu es hors ligne et cette extension n'a pas encore été ouverte sur cet appareil. »
- **Remarque** : tout le reste du mode avion fonctionne (liste, galerie et lot de `bbb`, Decks, proposition, deck gardé). Seule la grande image d'une fiche non gardée hors ligne manque (`audit/shots/avion-fiche-bbb-5.png`, 1 image cassée sur 2), ce qui est cohérent avec le périmètre.

### M5. Un lot d'une seule couleur ne donne qu'une proposition, sans explication

- **Étapes** : lot `ccc`, 33 cartes rouges, puis Decks.
- **Constaté** : une seule proposition (« Rouge volant »), alors que l'écran promet trois decks. Capture : `audit/shots/s-decks-rouge.png`.
- **Attendu** : une phrase du type « Tes cartes sont presque toutes rouges : une seule proposition possible ».
- **Cause probable** : `src/presentation/decks/DecksPage.tsx` (aucun message quand il y a moins de 3 propositions).

### M6. Accords au singulier : « tes 1 carte », « Les 1 cartes »

- **Étapes** : lot d'une seule carte (`ddd`), puis Decks, puis la proposition.
- **Constaté** : « Construits à partir de tes 1 carte » et « Les 1 cartes ». Le deck proposé a 1 carte et 17 Îles, mais l'avertissement « Il faut au moins 23 sorts… » est bien présent. Captures : `audit/shots/s-decks-1-carte.png`, `audit/shots/s-deck-1-carte.png`.
- **Cause probable** : `src/presentation/decks/DecksPage.tsx`, `src/presentation/decks/DeckView.tsx` (`Les {spellCount} cartes`).

### M7. Chiffres de simulation différents entre la proposition et le même deck gardé

- **Étapes** : ouvrir une proposition (« Un 2 au tour 2 : 47 % »), puis toucher « Garder ce deck ».
- **Constaté** : le deck gardé, avec exactement les mêmes cartes, affiche 45 %. Le pourcentage change sous les yeux du joueur.
- **Attendu** : les mêmes chiffres, par exemple en gardant la même graine pour l'analyse du deck gardé.
- **Cause probable** : `src/presentation/decks/DeckPages.tsx` (`SavedDeckPage` refait `analyzer.analyze` avec une autre entrée et une autre graine) et `src/domain/recommendation/simulation.ts`.

### M8. Renommer : ni « Annuler » ni Échap

- **Écrans** : lot et deck gardé.
- **Constaté** : une fois le champ ouvert, on ne peut que l'enregistrer : Échap ne ferme pas le champ, et il n'y a pas de bouton Annuler. Un nom vide devient « Lot sans nom » ou « Deck sans nom », sans prévenir.
- **Cause probable** : `src/presentation/collection/PoolPage.tsx` (`PoolTitle`), `src/presentation/decks/DeckPages.tsx`.

### M9. Recherche par nom sans résultat : aucun message

- **Étapes** : dans le lot, taper « zzzz » dans « Ou cherche par nom ».
- **Constaté** : rien ne s'affiche. La recherche d'extension, elle, affiche « Aucune extension trouvée ».
- **Cause probable** : `src/presentation/collection/PoolPage.tsx` (`NameEntry`).

### M10. Importer deux fois le même fichier crée deux lots identiques

- **Étapes** : exporter un lot, puis l'importer deux fois.
- **Constaté** : deux lots « Export » de 5 cartes. Les decks additionnent alors les cartes en double, sans avertissement.
- **Attendu** : prévenir (« Un lot du même nom existe déjà ») ou suffixer le nom (« Export (2) »).
- **Remarque** : les fichiers invalides sont bien refusés (JSON cassé, fichier vide, autre format, PNG, autre extension), avec des messages clairs (`audit/shots/s-import-erreur.png`).

### M11. Liens de retour et petites cibles

- **Constaté (téléphone et PC)** : les liens « ← Mes cartes », « ← Galerie », « ← Tous les decks », « ← Extensions » et « Revenir à la liste des extensions » font 20 px de haut, sous le minimum de 24 px de WCAG 2.5.8. Sur téléphone, d'autres cibles restent sous les 44 px recommandés : les pastilles de couleur (40 px), les cases des filtres de la galerie (case de 13 px, libellé de 24 px), « Terminer » dans le bandeau d'ajout (24 px), le lien « Galerie » d'une extension complémentaire (24 px) et les liens « carte précédente / suivante » de la fiche (24 px). Le bouton « Renommer », les boutons − et + (44 px) et la barre d'onglets sont bons.
- **Cause probable** : `src/presentation/app/styles.css`.

### M12. Noms accessibles : « Druide Sauvage BBB-3EN »

- **Écran** : fiche d'une carte.
- **Constaté** : le badge « EN » est dans le `<h2>` sans séparation. Un lecteur d'écran lit « …BBB-3EN ».
- **Cause probable** : `src/presentation/cards/CardPage.tsx` (le badge pourrait porter `aria-label="en anglais"` ou être sorti du titre).

### M13. axe : `label-content-name-mismatch` en galerie, mode ajout

- **Écran** : galerie en mode « ajouter à mon lot » (`audit/shots/tel-10-galerie-ajout-inv.png`).
- **Constaté** : l'`aria-label` des boutons (« Ajouter Loup des Brumes INV-1 au lot (déjà 1) ») ne contient pas le texte visible (« EN », « ×1 »). Gravité « serious » pour axe : la commande vocale ne trouve pas le bouton par ce qu'elle voit.
- **Cause probable** : `src/presentation/cards/GalleryPage.tsx` (`GalleryItem`).

### M14. Extension inexistante : on peut y créer un lot

- **Étapes** : ouvrir `#/extensions/zzz/mes-cartes`.
- **Constaté** : « Mes cartes : ZZZ », avec la création de lot possible. Dans la galerie de `zzz`, le simulateur renvoie une liste vide, donc « Garder hors ligne : environ 0 o, les images des 0 cartes ». Le vrai Scryfall renverrait une erreur 404 : ce second point n'est **pas vérifiable** ici. Capture : `audit/shots/s-extension-inconnue.png`.
- **Attendu** : « Extension inconnue » quand le code n'est pas dans la liste des extensions.

---

## Suggestions

- **S1. Cartes bonus mêlées aux cartes principales** dans la galerie et dans l'ordre de balayage de la fiche : `BBB-1`, `BBX-1`, `BBB-2`, `BBX-2`, `BBB-3`… On attendrait plutôt les cartes bonus à la suite. Sur la fiche de BBX 2, les voisines sont BBB-2 et BBB-3. Fichiers : `src/presentation/cards/use-set-cards.ts` ou le tri de `src/domain/cards/card-filters.ts`.
- **S2. Saisie « INV 1 » avant d'avoir ajouté l'extension** : le message « Aucune carte n° INV 1 dans cette extension » pourrait proposer « Ajouter Invités des Brumes au lot ? » quand le code correspond à une extension connue (`PoolPage.tsx`, `NumberEntry`).
- **S3. « Effacer les filtres »** est affiché même sans aucun filtre actif (`GalleryFilters.tsx`).
- **S4. Écran Decks juste après le clic** : avec un CPU ralenti ×4, rien ne change pendant environ 0,5 s, puis « Calcul des decks en cours… » ne s'affiche que 30 ms avant les résultats. L'analyseur (`createDeckAnalyzer`, simulation) semble calculé pendant le rendu, dans `useReserve` (`src/presentation/decks/use-reserve.ts`), avant le premier affichage. Le calculer après l'affichage, ou dans un Web Worker comme prévu, rendrait l'écran plus vivant.
- **S5. Une seule voie pour annuler** : la saisie par numéro a « Annuler », mais pas la saisie par nom, la galerie en mode ajout ni le − d'une tuile.
- **S6. Retour navigateur après « Garder ce deck »** : il ramène à la proposition d'origine, et les échanges faits avant de garder n'y sont plus. Ce n'est pas faux, mais c'est déroutant ; `navigate(…, { replace: true })` éviterait ce passage.

---

## Performances perçues : arrivée des trois propositions

Lot `bbb` de 53 cartes (dont une carte bonus et une carte d'une extension complémentaire), téléphone émulé (Pixel 7, `audit/vues.cjs`) :

| CPU          | Clic → 3 propositions | Ouverture d'une proposition | Rechargement direct d'une proposition | Panneau + options d'échange |
| ------------ | --------------------- | --------------------------- | ------------------------------------- | --------------------------- |
| ×1 (machine) | 183 ms                | 75 ms                       | 260 ms                                | 133 ms                      |
| ×4 (ralenti) | 571 ms                | 96 ms                       | 977 ms                                | 282 ms                      |
| ×6 (ralenti) | 737 ms                | 651 ms                      | 2 020 ms                              | 434 ms                      |

L'objectif de moins de 2 s est tenu pour l'arrivée des trois propositions, même avec le CPU ralenti 6 fois. Seul le rechargement direct d'une proposition (cache en mémoire perdu) atteint 2 s à ×6. Le ralentissement du CPU n'est qu'une **approximation** d'un téléphone : à confirmer sur le vrai téléphone de Hugo. Saisie automatisée de 51 numéros : 1,3 à 1,5 s, sans perte de saisie.

---

## Ce qui fonctionne bien (vérifié)

- **Saisie par numéro** :
  - « 012 » trouve le n° 12 ;
  - « 250/286 » trouve le n° 250 dans `ccc`, et donne « aucune carte » dans `bbb` (pas de n° 250) ;
  - « BBX 1 », « bbx-2 » et « 7 » sont reconnus ;
  - « 999 », « abc » et « 0 » sont refusés, bouton « Ajouter » désactivé ;
  - pavé numérique (`inputmode="numeric"`), focus gardé dans le champ, « Annuler » efficace.
- **Saisie par nom** : trouve aussi le nom de la face arrière d'une carte recto verso.
- **Recto verso** : « Retourner la carte » change bien d'image sur la fiche.
- **Extensions complémentaires** : ajout, saisie « INV 2 », « Retirer » désactivé tant qu'une carte de l'extension est dans le lot, galerie de l'extension complémentaire en mode ajout, puis « Terminer » qui ramène au lot ; la fiche complète d'une carte INV s'ouvre dans son extension.
- **Galerie en mode ajout** : compteur « ×2 » sur l'image ; un lien `?ajouter=` vers un lot supprimé n'affiche pas le bandeau.
- **Balayage** de la fiche (événements tactiles par CDP) : vers la gauche, carte suivante ; vers la droite, carte précédente ; un geste vertical ne change rien ; le retour ramène à la galerie. Les flèches du clavier marchent sur PC.
- **Navigation** :
  - rechargement et lien profond d'un lot dans un nouvel onglet ;
  - « Lot introuvable » et « Deck introuvable » avec lien de retour ;
  - page 404 ;
  - après suppression d'un lot, le retour navigateur affiche « Lot introuvable ».
- **Decks gardés après suppression du lot** : toujours consultables (écran Decks : « Aucune carte saisie », le deck gardé reste listé et s'ouvre).
- **Échange avec la réserve** : la courbe et le résumé se mettent à jour (17 → 18 créatures). « Copier la liste » écrit bien la liste dans le presse-papiers.
- **Pannes** :
  - Scryfall en 500 : message clair et « Réessayer », qui fonctionne une fois Scryfall revenu ;
  - hors ligne sans cache : message clair sur la liste et sur la galerie ;
  - Scryfall lent : « Chargement des extensions… » et « Chargement des cartes… » affichés.
- **Accessibilité** :
  - focus clavier visible partout (contour de 3 px, aucun élément sans contour sur 40 Tab) ;
  - Échap ferme le panneau et rend le focus à la tuile ;
  - axe-core : aucune violation sur 20 écrans × 2 appareils, en dehors de M13.
- **Affichage** : aucun débordement horizontal sur téléphone (les pastilles de couleur défilent dans leur propre bande, `overflow-x: auto`).
- **En-têtes Scryfall** : `Accept: application/json;q=0.9,*/*;q=0.8` envoyé. Dans un navigateur, l'en-tête `User-Agent` reste celui du navigateur, ce qui est attendu et documenté dans `scryfall-client.ts`.

## Ce que je n'ai pas pu tester

- **Le vrai Scryfall** : formats réels, extensions réelles, Universes Beyond, 404 sur une recherche vide (voir M14), débit réel de 10 requêtes par seconde.
- **De vrais téléphones** : iOS Safari, clavier virtuel réel, vrai geste tactile (le balayage a été simulé par CDP), presse-papiers sur iOS, téléchargement du fichier JSON sur téléphone, installation de la PWA.
- **Les performances sur un vrai téléphone** : seulement un CPU ralenti.
- **Le bouton « Garder hors ligne » lui-même** : il est couvert par l'e2e existant, je ne l'ai pas relancé. Le mode avion a été testé sans lui, avec le cache du service worker.
- **Les migrations Dexie** depuis une ancienne base, le manque de place (quota) et l'effacement des données par Safari.
- **Les lecteurs d'écran** : seulement les contrôles automatiques d'axe et des vérifications de focus.
- **La pertinence des recommandations** sur de vraies cartes : les données fictives sont trop régulières pour en juger.
