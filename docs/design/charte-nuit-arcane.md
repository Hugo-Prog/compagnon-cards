# Charte « Nuit arcane »

Proposée le 14 décembre 2026, à valider par Hugo. Objectif : une appli moins « triste », qui
évoque l'univers des jeux de cartes de fantasy (grimoire, mana, cartes qu'on distribue et
qu'on révèle) sans rien copier : aucune police, image ni élément graphique d'un autre jeu ou
d'une autre appli.

## Deux thèmes, au choix dans les Réglages

| Thème                    | Ambiance                                                  |
| ------------------------ | --------------------------------------------------------- |
| Nuit arcane (par défaut) | fond de nuit étoilée, nébuleuses aux couleurs du mana, or |
| Parchemin                | l'ancienne charte claire, à peine réchauffée              |

Le choix vit dans `localStorage` (`compagnon-cards.apparence`) : c'est une préférence
d'affichage, pas une donnée du joueur. Il est posé sur `<html>` (`data-theme`,
`data-motion`) avant le premier rendu, pour éviter un flash de l'autre thème.

## Où sont les choses

- `src/presentation/app/themes.css` : **les thèmes, et seulement des variables**. Un bloc par
  thème : couleurs, polices, formes, décor (fond, étoiles, verre), lueurs et halos, boutons,
  couleurs de mana. Le haut du fichier décrit chaque famille de variables.
- `src/presentation/app/styles.css` : la mise en page et les composants, qui lisent ces
  variables.
- `src/presentation/app/arcane.css` : décor, lueurs et animations, qui lisent aussi ces
  variables.
- `src/presentation/app/appearance.ts` : lecture, enregistrement et application du choix.
- `src/presentation/decks/aura.ts` : les couleurs d'un deck en variables CSS (`--aura-1`,
  `--aura-2`), pour le liseré et le halo de ses propositions.

## Un thème = un bloc de variables

Aucune feuille, hors `themes.css`, ne teste quel thème est actif, et aucune ne contient de
couleur en dur : un test (`themes.test.ts`) le vérifie. Les boutons, par exemple, prennent leurs
couleurs dans `--bouton-fond`, `--bouton-reflet` et `--bouton-texte`, que chaque sorte de bouton
redéfinit (le bouton doré d'un panneau : `.button-primary`).

Ajouter un thème revient donc à écrire un bloc dans `themes.css` qui redéfinit les variables
voulues. Les premières ambiances d'extension (Toile et bande dessinée, Espace et passerelle)
étaient faites ainsi ; elles ont laissé place aux fiches de style par extension
(`ambiances/<code>.json`, appliquées par `use-fiche-theme.ts`, qui redéfinit les mêmes variables
sur `<html>` ; voir `docs/idees/theme-par-extension.md`). Le mode est posé sur `<html>` par
`data-mode`, l'ambiance par `data-ambiance` (toujours classique dans `themes.css`).

## Effets

- Titres en romain à empattements, filet doré sous les titres de page.
- Boutons dorés avec un reflet au survol et un léger enfoncement au toucher.
- Tuiles : halo selon la rareté (argent, or, orange pour les mythiques), carte qui se soulève
  au survol ; sur les piles du deck (grand écran), la carte survolée passe au-dessus.
- Cartes « distribuées » une à une à l'arrivée d'une grille, fiche qui se retourne en
  s'ouvrant, pastille de quantité qui rebondit, étoiles qui s'allument, courbe de mana qui
  monte, fondu entre les écrans.
- Propositions de decks : liseré et halo aux couleurs du deck.

## Règles respectées

- Les images des cartes ne sont jamais recouvertes, filtrées ni déformées : les effets restent
  autour (ombres, halos, mouvement de la tuile entière). Les symboles d'extension, noirs, sont
  posés sur un disque clair au lieu d'être recolorés.
- Les animations s'arrêtent si le système demande moins de mouvement
  (`prefers-reduced-motion`) ou si le joueur choisit « Animations réduites ».
- Le fondu entre écrans ne joue que sur l'opacité : une transformation ferait de `<main>` le
  repère des panneaux fixes (fiche d'une carte) pendant l'animation.
