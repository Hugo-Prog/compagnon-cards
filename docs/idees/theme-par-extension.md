# Idée : un thème par extension (validée, v0.4.0)

Proposée par Hugo le 19 décembre 2026. Rien n'est codé, mais la charte y est prête : depuis la
charte « Nuit arcane », un thème n'est qu'un bloc de variables dans
`src/presentation/app/themes.css` (couleurs, polices, fonds, lueurs, boutons…).

## Le principe

Quand on navigue dans une extension (galerie, lots, decks), l'appli prend une ambiance qui
rappelle cette extension : couleurs, police des titres, motif de fond. Par exemple, une
extension sur le thème des super-héros pourrait avoir une ambiance « bande dessinée » : trame de
points, titres en capitales épaisses, couleurs franches.

## Comment ça marcherait

- Un bloc par extension dans `themes.css`, par exemple
  `:root[data-theme-extension='xyz'] { … }`, qui redéfinit seulement les variables voulues :
  `--police-titres`, `--fond-decor`, `--lueur-rgb`, `--accent`, `--filet-titre`…
- `Layout` pose `data-theme-extension` sur `<html>` quand l'adresse est dans une extension qui a
  un thème, et l'enlève ailleurs.
- Le thème de l'extension se superpose au thème choisi (Nuit arcane ou Parchemin). Il faudra
  sans doute deux variantes par extension, sombre et claire, ou se limiter aux variables qui
  vont avec les deux (police, motif, couleur des lueurs).
- Dans les Réglages, une case « Ambiance de l'extension » pour la couper.

## Les limites à respecter (contenu de fan)

- **Rien d'officiel** : ni logo, ni police d'une marque (Wizards, Marvel ou autre), ni image
  tirée d'une illustration ou d'un produit. Les motifs (toile, trame de points…) sont dessinés
  par nous, en CSS ou en SVG simple.
- **Polices** : seulement des polices libres (licence OFL, par exemple), servies par l'appli
  elle-même, car la CSP n'autorise pas de police chargée depuis un autre site. Chaque police
  ajoute du poids : une ou deux au plus, chargées seulement quand l'extension est ouverte.
- **Les images des cartes ne changent jamais** : l'ambiance reste autour, jamais par-dessus.
- **Lisibilité** : chaque thème garde les contrastes de l'accessibilité (4,5 pour 1 pour le
  texte).

## Décisions (19 décembre 2026)

1. **Premières extensions** : Marvel's Spider-Man et Star Trek. Deux ambiances originales,
   dessinées par nous : une ambiance « bande dessinée et toile » pour l'une, une ambiance
   « espace et console de bord » pour l'autre, sans logo, police ni élément graphique officiel
   (ce sont des cartes Universes Beyond : leurs images ne s'affichent que via Scryfall, ligne de
   copyright intacte, et rien de leur univers n'est repris dans la charte).
2. **Où** : l'ambiance s'applique dans l'extension. Un réglage permet de choisir : ambiance
   classique partout (Nuit arcane ou Parchemin), ambiance de l'extension ouverte, ou une
   ambiance d'extension sur toute l'appli.
3. **Remplacement complet** : une ambiance d'extension remplace entièrement Nuit arcane ou
   Parchemin.
4. **Sombre et clair pour chaque ambiance** : Nuit arcane et Parchemin deviennent les deux modes
   de l'ambiance classique ; chaque ambiance d'extension a aussi son mode sombre et son mode
   clair. Le réglage « Mode » (sombre ou clair) est donc distinct du réglage « Ambiance ».

## Réalisé (19 décembre 2026)

- `src/domain/sets/ambiance.ts` : les ambiances et la reconnaissance d'une extension par son nom
  (« Spider-Man » ou « Marvel » pour Toile et bande dessinée, « Star Trek » pour Espace et
  passerelle). Retiré le 21 décembre 2026 avec les dessins de la Partie : les fiches de style par
  extension l'ont remplacé (voir « Cohérence des écrans » plus bas).
- `src/presentation/app/themes.css` : quatre blocs de variables (deux ambiances, sombre et clair).
  Un bloc sombre ne s'applique qu'en mode sombre (`:not([data-mode='clair'])`) ; un bloc clair
  part de Parchemin pour ce qu'il ne redéfinit pas.
- Réglages › Apparence : « Mode » (sombre ou clair) et « Ambiance » (celle de l'extension
  ouverte, par défaut ; classique partout ; ou une ambiance d'extension partout).
- Une partie lancée depuis un deck gardé prend l'ambiance de son extension.
- Polices : seulement des polices du système (Impact pour les titres de Toile, Bahnschrift ou
  DIN pour Espace), avec un repli générique ; rien à télécharger.

## Bandeau illustré (20 décembre 2026, branche de test `feature/bandeau-illustre`)

Décisions de Hugo, après deux maquettes : les dessins faits main (Toile, Espace, Avatar) sont
abandonnés au profit des illustrations des cartes de l'extension (règle de CLAUDE.md :
illustration seule, intacte, crédit dans la même vue).

- **Bandeau** en tête de la galerie : une illustration, sous un dégradé de la couleur de
  l'extension posé depuis le bord du titre, transparent (l'illustration se voit à travers).
  Le symbole officiel de l'extension (SVG de Scryfall, tel quel sur une pastille claire), le
  titre dans la police de la fiche, le crédit de l'illustration.
- **Sources** (menu ouvert par l'icône en haut à droite) : « Mes favorites » (les étoiles de
  l'extension, partagées avec la Partie ; sans étoile, les cartes de la fiche, sinon les
  terrains), « Une carte choisie » (un choix fixe, touché dans la galerie), les terrains de
  l'extension, au hasard parmi les marquantes, au hasard parmi toutes les cartes, ou « Mon
  image » (importée ou collée, partagée avec la Partie).
- **Affichage**, pour toutes les sources : « Unique » (une illustration au hasard) ou
  « Défilement » (toutes à la suite, sans fin, à la vitesse choisie : lente, normale ou
  rapide ; arrêtées si l'on réduit les animations).
- **Favorites** : une seule liste d'étoiles par extension, pour le bandeau et la Partie. « Les
  étoiler dans la galerie » ouvre la galerie en mode étoile, depuis n'importe quel onglet.
- **Mon image** : « Bandeau seulement » (recadrée à la taille du bandeau) ou « Tout l'écran »
  (en fond de l'extension, sous un dégradé transparent de sa couleur), cadrée dans une fenêtre :
  entière ou remplissant l'écran, à gauche, au centre ou à droite, zoom, et l'on fait glisser.
- **Illustrations hautes** (cartes sans bordure, sagas) : leur format est mesuré au
  chargement ; plus hautes que larges, elles se montrent entières, calées à droite.
- **Fiches** : `ambiances/<code>.json` (voir `ambiances/README.md`) : couleurs, police libre
  (Bangers, Cinzel, Michroma, Oranienbaum, Marcellus SC, licence OFL, servies par l'appli),
  décor étoilé, cartes représentatives. Plusieurs styles possibles (Final Fantasy : « Logo
  blanc » et « Menu de jeu »). Sans fiche : un dégradé de la couleur dominante des cartes.
- **Logos** (solution 2) : chacun importe ses logos (fichiers, plusieurs à la fois, ou collés
  depuis le presse-papiers) ; ils restent sur l'appareil et remplacent le titre écrit.
  L'appli n'en livre aucun.
- Sur grand écran, l'illustration reste à droite à une taille raisonnable : l'`art_crop` de
  Scryfall est petit (environ 626 × 457 pixels), il deviendrait flou en pleine largeur.

### Onglets de l'extension (maquette v4 validée)

- Sous le bandeau, trois onglets : **Galerie**, **Mes cartes** (les lots de l'extension, un
  nouveau lot, l'import, et l'accès aux « Decks proposés ») et **Decks** (les decks gardés de
  l'extension). Le bandeau, le fond et les couleurs restent ; seul le contenu change.
- Le menu principal « Decks » montre tous les decks gardés, rangés par extension ; « Mes
  cartes » reste la collection complète.
- Sur grand écran, la galerie garde des cartes d'une taille lisible et en met autant par ligne
  que la place le permet (sept sur un écran de 1440 pixels) ; trois sur téléphone.

### Cohérence des écrans (maquette v5 validée le 21 décembre 2026)

- **Mes cartes** et **Decks** : un bandeau fait des illustrations des extensions de la
  collection, puis chaque extension sous son petit bandeau, à ses couleurs et dans sa police.
  Les decks proposés ouverts depuis Mes cartes y ramènent.
- **Le lot** s'ouvre dans le cadre de son extension (bandeau compact, onglets) : un seul champ
  de saisie (numéro, « MAR 12 » ou nom), l'appareil photo à côté, le reste dans « ⋯ ».
- **Réglages** : Sombre ou Clair, puis l'ambiance de l'extension ouverte, la classique partout,
  ou celle d'une extension partout, choisie dans une fenêtre d'aperçus. Un style au ton imposé
  (Logo blanc, Avatar) grise le mode, avec une phrase qui dit pourquoi. Les anciennes ambiances
  dessinées « Toile » et « Espace » passent aux styles Spider-Man et Star Trek.
- **Nettoyage** (21 décembre 2026, validé par Hugo) : les dernières traces de « toile » et
  « cosmos » quittent le code. La Partie ne dessine plus de fond de repli : sans image ni
  illustration de carte, la moitié garde la couleur du joueur. Une partie gardée avec l'ancien
  champ `ambiance` se relit sans lui. Les images de fond importées sous « toile » ou « cosmos »
  passent sous « spm » ou « trk » (version 8 de la base), sauf si l'extension a déjà la sienne.
- **Partie** : le fond d'un joueur en pastilles (favorites, marquantes, toutes, choisie),
  « Quitter » dans la barre du bas, le menu en tuiles.
- **Galerie** : un zoom − / + règle la taille des cartes (gardé sur l'appareil).
