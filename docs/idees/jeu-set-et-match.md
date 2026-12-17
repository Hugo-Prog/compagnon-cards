# Idée : « Jeu, set et match » (validée dans ses grandes lignes)

Proposée par Hugo le 14 décembre 2026 ; ses réponses aux questions ouvertes datent du 17 décembre (voir « Décisions » en fin de document). Rien n'est codé : il reste à placer l'idée dans une version (`docs/versions/`).

Nom retenu par Hugo : **« Jeu, set et match »**, provisoire jusqu'à la recette. L'expression vient du tennis ; « match » fait aussi un clin d'œil aux applis de rencontre, dont on ne cite aucune marque dans l'appli. Premier nom de travail : « deck au coup de cœur ».

## Le principe

Les cartes passent une à une, en grand, comme sur une appli de rencontre :

- **à droite** (ou bouton « Je la prends ») : la carte entre dans le deck ;
- **à gauche** (ou bouton « Je passe ») : elle est écartée.

Il y a deux usages bien distincts. On les sépare pour ne pas mélanger un outil et un jeu.

## 1. L'outil : trier son lot (petit, utile tout de suite)

Pour construire son propre deck à partir d'un lot, sans passer par les propositions de l'appli.

- Les cartes du lot défilent, triées par couleur puis par coût, ou au hasard.
- Garder ou écarter n'est **pas définitif** : on peut revenir sur une carte.
- Un compteur montre l'avancement en continu : sorts gardés sur 23, courbe de mana, nombre de créatures. Les terrains sont ajoutés à la fin avec la répartition déjà calculée par l'appli (`planMana`).
- Le résultat devient un deck gardé, comme une proposition. L'écran du deck, son guide et le mode avion fonctionnent donc sans rien changer.

C'est la suite naturelle de l'écran du deck de la v0.3.

## 2. Le mode de jeu : « Jeu, set et match » (le nouveau mode)

C'est l'invention de Hugo : construire un deck avec de l'enjeu, en pariant sur les cartes à venir.

**Règles proposées**

1. Le joueur choisit sa source :
   - **son lot** : les cartes qu'il possède ;
   - **une extension** : des cartes qu'il ne possède pas forcément (voir plus bas).
2. Les cartes arrivent une à une, **au hasard** (tirage piloté par une graine, pour pouvoir rejouer la même partie).
3. Chaque choix est **définitif** : une carte prise ne sort plus du deck, une carte passée ne revient plus.
4. La partie s'arrête quand le deck a ses 23 sorts, ou quand la pile est vide. Les 17 terrains de base sont ajoutés automatiquement selon les couleurs prises.
5. Niveau de difficulté, au choix : un nombre limité de « Je passe » (par exemple 15). Le joueur doit alors accepter des cartes moyennes. Par défaut, les « Je passe » sont illimités.

**Les probabilités, au service du suspense**

À chaque carte, l'appli peut afficher, **seulement si l'option « pour apprendre » est cochée** :

- ce qu'il reste dans la pile : « encore 34 cartes, dont 9 créatures rouges » ;
- la chance de revoir une carte au moins aussi bonne dans sa couleur, d'ici la fin. C'est un calcul hypergéométrique, déjà codé dans `probability.ts` (`atLeast`) ;
- la note de la carte (étoiles déjà calculées par `evaluateCard`).

**La fin de partie**

- Le deck obtenu est évalué avec le même calcul que les propositions (`createDeckScorer`).
- L'appli le compare au meilleur deck possible avec la même pile : « ton deck vaut 84 % du meilleur deck possible ». Elle montre les deux ou trois moments où un autre choix aurait le plus rapporté.
- Le deck peut être gardé, puis consulté hors ligne et joué avec ses vraies cartes quand la source est son lot.

**La variante « extension »**

Pour piocher dans toute une extension, un tirage au hasard pur donnerait souvent un deck injouable. Deux solutions :

- **Simple et juste : partir des boosters simulés.** On ouvre 6 Play Boosters (le scellé prévu au MVP) et leurs cartes forment la pile. La rareté est alors respectée naturellement, et l'appli affiche déjà « simulation approximative ».
- **Pile équilibrée** : on tire un pourcentage de l'extension par catégorie (créatures par coût, éliminations, autres sorts), avec des quotas calqués sur la recette d'un deck de 40 cartes (`DECK_RULES`). Le deck reste ainsi jouable quelles que soient les décisions.

Je recommande la première : elle réutilise le simulateur de boosters du MVP au lieu d'inventer une rareté maison.

## Ce que ça demande techniquement

- **Domaine** : un état de partie en fonctions pures (pile tirée, cartes prises et passées, passes restantes), le tirage avec graine (`random.ts` existe), et le score final relatif au meilleur deck.
- **Écrans** : une carte en grand avec le geste de balayage (déjà en place sur la fiche d'une carte), deux gros boutons pour l'accessibilité, un résumé continu (courbe, couleurs, compteur), un écran de fin.
- **Données** : une partie en cours sauvegardée sur l'appareil (Dexie), pour la reprendre plus tard.
- **Tests** : partie rejouée à l'identique avec la même graine, choix définitifs, fin de partie, score.

## Où le placer

- **L'outil « trier son lot »** : dans la v0.4, avec les boosters et le scellé, parce qu'il sert aussi à construire son deck scellé soi-même.
- **Le mode de jeu** : juste après le scellé, la pile venant d'un lot ou de 6 boosters simulés. Ses choix définitifs, une carte après l'autre, en font un excellent entraînement au draft prévu en V2, avec la même mécanique de « pick ».

## Décisions (17 décembre 2026)

1. **Probabilités** : affichées seulement avec l'option « pour apprendre ». Par défaut, le joueur parie à l'aveugle, ce qui garde le suspense.
2. **Limite de « Je passe »** : seulement comme niveau de difficulté, pas dans la règle de base. À revoir après une première recette fonctionnelle.
3. **Nom** : « Jeu, set et match », provisoire. Idée pour coller au nom : quand une carte est prise, un court « Match ! » s'affiche (désactivé avec « Animations réduites »).
