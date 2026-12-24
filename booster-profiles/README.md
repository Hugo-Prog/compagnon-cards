# Profils de boosters

Un fichier par extension, `booster-profiles/<code>.json` (code de l'extension en minuscules),
lu par le simulateur d'ouverture (`src/domain/boosters/open-booster.ts`) et vérifié par
`src/infrastructure/boosters/booster-profiles.ts` : une faute de saisie casse la CI.

Chaque profil est **sourcé** (`source` : la fiche officielle de composition de Wizards quand
elle existe) et corrigeable sans toucher au code. Les taux non publiés en font une
« simulation approximative », ce que l'appli affiche.

```json
{
  "set": "abc",
  "version": 1,
  "source": "https://…/fiche-de-composition",
  "notes": "Taux des mythiques variantes non publiés : estimés au prorata du nombre de cartes.",
  "slots": [
    {
      "label": "Rare ou mythique",
      "count": 1,
      "options": [
        { "weight": 82, "rarity": ["rare"], "printing": "main" },
        { "weight": 12, "rarity": ["mythic"], "printing": "main" },
        { "weight": 2.5, "rarity": ["rare"], "printing": "variant", "border": "bordered" },
        { "weight": 0.5, "rarity": ["mythic"], "printing": "variant", "border": "bordered" },
        { "weight": 3, "rarity": ["rare", "mythic"], "printing": "variant", "border": "borderless" }
      ]
    },
    {
      "label": "Terrain",
      "count": 1,
      "options": [
        { "weight": 40, "rarity": ["common"], "filter": "nonbasic-land", "printing": "main" },
        {
          "weight": 10,
          "rarity": ["common"],
          "filter": "nonbasic-land",
          "printing": "main",
          "foil": true
        },
        { "weight": 20, "filter": "basic-land", "fullArt": true },
        { "weight": 5, "filter": "basic-land", "fullArt": true, "foil": true },
        { "weight": 20, "filter": "basic-land", "fullArt": false },
        { "weight": 5, "filter": "basic-land", "fullArt": false, "foil": true }
      ]
    }
  ]
}
```

- `source` : l'adresse exacte de la fiche ou de l'article d'où viennent les taux.
- `notes` (facultatif) : ce que le profil approche, dit honnêtement (taux non publiés estimés,
  variantes de taux différents réunies dans un groupe), et la source de chaque plage de numéros
  (voir « Plages de numéros » plus bas).
- `slots` : les emplacements du booster, dans l'ordre ; `count` : combien de cartes.
- `options` : ce qui peut sortir, au prorata de `weight` (strictement positif). Une possibilité
  est un groupe de cartes ; la carte est tirée au hasard dans le groupe. Les poids peuvent être
  les pourcentages publiés (`83.7`) : seul leur rapport compte.
- `rarity` (facultatif) : raretés admises, parmi `common`, `uncommon`, `rare`, `mythic`,
  `special`, `bonus`.
- `filter` (facultatif) : `basic-land`, `nonbasic-land`, `land` ou `nonland`.
- `foil` (facultatif) : carte brillante.
- `printing` (facultatif) : `main` pour la seule impression principale de chaque carte dans son
  extension (la carte de base, qu'elle ait une bordure ou non), `variant` pour ses autres
  impressions (cadre « Dragon hoard », « LCARS », sans bordure « scene »…). Voir la règle
  ci-dessous.
- `border` (facultatif) : `borderless` pour les seules cartes sans bordure (variantes
  « scene », « panel »…), `bordered` pour toutes les autres, y compris celles dont la bordure
  n'est pas connue (cartes gardées avant la v0.4).
- `frameEffect` (facultatif) : effet de cadre que la carte doit porter, tel que Scryfall le
  nomme sur la fiche anglaise : `showcase` (cadre propre à l'extension : « Dragon hoard »,
  « LCARS »…), `inverted` (cartes « scene », « book cover »…), `extendedart` (illustration
  étendue). Il sépare deux familles de variantes de même bordure et écarte les variantes qui
  n'ont pas l'effet demandé ; une carte dont les effets ne sont pas connus (gardée avant la v0.4)
  n'en porte aucun.
- `fullArt` (facultatif) : `true` pour les seules cartes à illustration intégrale (terrains de
  base « full art »), `false` pour les autres (attribut inconnu compris).
- `set` (facultatif) : extension d'une feuille bonus ou de cartes invitées, si ce n'est pas celle
  du profil. Ses cartes doivent être chargées avec celles de l'extension du profil.
- `collectorNumbers` (facultatif) : plage de numéros de collection admis, bornes comprises, par
  exemple `{ "from": 214, "to": 238 }`. Elle s'ajoute aux autres conditions, et fait autorité
  sur la marque « dans les boosters » de Scryfall. Voir « Plages de numéros » : elle n'est
  permise que là où les attributs et la marque ne suffisent pas.

Les variantes d'impression se décrivent d'abord par leurs **attributs** (`printing`, `border`,
`frameEffect`, `fullArt`) : l'appli fait elle-même le lien avec les cartes chargées, sans
numéro vérifié à la main.

## Plages de numéros

Une plage de numéros (`collectorNumbers`) est permise **quand aucun attribut gardé par l'appli ne
distingue les impressions**, ou quand la marque « dans les boosters » de Scryfall manque sur des
impressions que la source met dans les Play Boosters, et seulement alors. La carte ne garde ni
ses finitions ni ses marques de promotion : pour l'appli, un double « surge foil » réservé aux
Collector Boosters est la même carte que l'impression des Play Boosters dont il a le cadre et la
bordure. Les cas rencontrés (vérifiés sur les vraies fiches les 23 et 24 décembre 2026) :

- les doubles brillants d'une famille de variantes (« surge foil » des cadres Dragon hoard, book
  cover, LCARS, classic Enterprise), de mêmes bordure et cadre que leur carte ;
- deux familles de mêmes attributs et de taux différents (« scene » et « book cover », toutes
  deux `inverted` et sans bordure) ;
- des terrains de base d'un autre produit (terrains saisonniers des Bundles, terrains « surge
  foil »), que rien ne sépare de ceux des Play Boosters ;
- une feuille bonus dont Scryfall range sous un même code les cartes de plusieurs extensions
  (MAR : 1 à 40 pour Spider-Man, 41 à 100 pour une autre extension) ;
- une carte à sortir à part : le terrain commun qui n'est pas bicolore, que la source compte
  parmi les communes et non parmi les terrains bicolores de l'emplacement Terrain ;
- des variantes des Play Boosters que Scryfall ne marque pas « dans les boosters » alors qu'il
  marque le reste de l'extension : les cartes scene, web-slinger et panel de Spider-Man (numéros
  199 à 231, 33 cartes), quand les numéros 1 à 198 portent la marque. Sans plage elles ne
  sortiraient jamais, et rien d'autre ne les sépare des impressions sans bordure des Collector
  Boosters (232 à 243), non marquées elles aussi.

Règles :

- **le profil fait autorité sur ses plages** (règle validée par Hugo, écrite le 24 décembre 2026) : une
  possibilité bornée par `collectorNumbers` prend les cartes de sa plage, que Scryfall les
  marque « dans les boosters » ou non. Une plage est relevée à la main dans la source ; la
  marque, elle, peut manquer sur toute une extension ou sur ses seules variantes. La plage ne
  remplace que la marque : rareté, sorte, impression, bordure, cadre et illustration restent
  exigés, et un jeton ne sort jamais. Une possibilité **sans** plage suit la marque comme avant
  (voir « Bordure, cadre et marque « dans les boosters » ») ;
- la plage **s'ajoute** aux attributs, elle ne les remplace pas : `printing`, `border`,
  `frameEffect` et `fullArt` restent écrits, ils disent ce qu'est la famille ;
- **chaque plage a sa source dans `notes`** : la légende des images de l'article de Wizards
  (« 0217_MTGHOB_Hoard » : numéro 217, cadre Dragon hoard), le nombre de cartes que l'article
  annonce pour la famille, et la phrase qui dit dans quel produit elle sort. Les bornes exactes
  se recoupent sur les fiches anglaises de Scryfall, où une famille est une suite de fiches de
  mêmes attributs. Le test des fiches livrées refuse une borne que les `notes` ne citent pas ;
- une plage ne contient **que des nombres** : aucun nom de carte, aucune donnée Scryfall ;
- une plage compare **la partie numérique en tête du numéro** : « 177† », « 12★ » ou « 342z »
  comptent pour 177, 12 et 342 ; un numéro sans chiffre en tête (« A-12 ») n'entre dans aucune
  plage. Comme une possibilité bornée ne lit plus la marque « dans les boosters », seuls les
  attributs écartent encore une impression à lettre ou à signe, ou une impression d'un autre
  produit numérotée dans la plage : avant d'écrire une plage, vérifier sur les fiches anglaises
  qu'aucune impression de ce genre n'a son numéro dedans. Aucune dans les trois fiches livrées au
  24 décembre 2026 ; dans le fichier groupé du 22 décembre, 27 extensions marquées ont en tout
  1 034 cartes non marquées numérotées parmi les marquées, certaines à signe (« 177† »,
  « 342z »). Le test du domaine fige ce comportement
  (`src/domain/boosters/open-booster.test.ts`) ;
- les impressions réservées à un autre produit restent hors de toute plage : elles ne sortent
  jamais, que Scryfall marque ou non l'extension « dans les boosters ». Une possibilité sans
  plage ne doit donc admettre, par ses seuls attributs, que des impressions des Play Boosters
  (en général les cartes de base, `"printing": "main"`).

Une extension sortie depuis mars 2026 n'a en général aucune carte marquée « dans les
boosters » chez Scryfall (32 des 85 extensions et feuilles bonus du périmètre au 22 décembre 2026) : toutes ses cartes comptent alors, et seules les plages écartent les impressions des
autres produits. Tout nouveau profil d'une extension récente en a donc besoin.

## Bordure, cadre et marque « dans les boosters »

La bordure et le cadre d'une variante sont ceux que dit sa **fiche anglaise** chez Scryfall,
pas ceux qu'on lui suppose : une possibilité qui demande une bordure ou un effet que les fiches
ne disent pas ne trouve aucune carte, et son poids est perdu. Le test
`src/infrastructure/boosters/bundled-booster-profiles.test.ts` ouvre chaque fiche livrée sur une
extension fictive de la forme de la vraie : pour chaque famille d'impressions, ses numéros de
collection, son nombre de cartes par rareté, sa bordure, ses effets de cadre, si Scryfall la
marque « dans les boosters » et si la source la met dans un Play Booster (des nombres et des
numéros seulement, aucune carte réelle). Il échoue si une possibilité n'y trouve aucune carte,
si une impression réservée à un autre produit peut sortir, si une impression des Play Boosters
ne sort jamais, si un emplacement n'admet pas exactement les cartes de chaque famille que la
source y met (leur nombre, écrit à la main d'après l'article), si une famille n'est pas tirée
à son taux publié, ou si la fiche n'admet plus les mêmes cartes le jour où Scryfall ne marque
que l'extension principale (la forme de Spider-Man, appliquée à chaque extension) : à chaque
nouvelle fiche, y décrire la forme de l'extension, et y écrire les
taux de l'article emplacement par emplacement, joker et carte brillante compris (cartes de
l'extension principale par rareté, variantes chiffrées, groupes « less than 1% » au prorata, part
brillante de l'emplacement Terrain). Compter les cartes ne voit pas un poids faux.

Pour une possibilité sans plage de numéros, seules sortent les cartes que Scryfall marque « dans
les boosters » (`booster`) ; jamais un jeton, plage ou non. Trois précautions, parce que cette
marque peut manquer sur une extension récente ou sur ses variantes :

- une possibilité bornée par ses numéros ne regarde pas la marque : le profil fait autorité sur
  ses plages (voir « Plages de numéros »). C'est ce qui fait sortir les variantes de Spider-Man,
  et ce qui garde les variantes de The Hobbit et de Star Trek si Scryfall y pose un jour la
  marque sur les seules cartes de base ;
- une carte vue en français est marquée dès que l'une de ses deux impressions (anglaise ou
  française) l'est : la marque tient au numéro de collection, pas à la langue ;
- si **aucune** carte (hors jetons) d'une extension n'est marquée, toutes ses cartes comptent,
  cartes réservées aux Collector Boosters comprises : c'est aux plages de numéros de la fiche de
  les écarter. La règle vaut extension par extension, feuille bonus comprise.

Règle de `printing`, calculée par l'appli à chaque tirage (`src/domain/boosters/printing.ts`) :

- dans une même extension, les impressions d'une même carte (même `oracleId`, à défaut même
  nom) forment un groupe ;
- l'impression principale est celle qui a le plus petit numéro de collection : on compare la
  partie numérique en tête (« 12 » avant « 12a » avant « 120 » ; un numéro sans chiffre en tête
  vient après), puis le numéro complet, puis l'identifiant, pour un ordre toujours le même ;
- les autres impressions du groupe sont des variantes ;
- un terrain de base n'est jamais une variante : une extension imprime plusieurs illustrations
  de chaque terrain de base, toutes principales (`fullArt` les distingue déjà) ;
- le résultat ne dépend pas de l'ordre de chargement des cartes.

Une carte qui n'existe dans l'extension principale qu'en version sans bordure (le numéro 14 de
Spider-Man, une rare) est donc principale : elle sort avec les cartes de base de sa rareté, pas
avec les variantes. Une variante à cadre particulier qui garde sa bordure (« LCARS ») se range avec
`"printing": "variant", "border": "bordered"` et sort à son propre taux, sans s'ajouter aux
cartes de base : une rare qui a une variante ne sort pas deux fois plus souvent qu'une autre.
Deux familles de même bordure se séparent par leur effet de cadre (« Dragon hoard » :
`"frameEffect": "showcase"` ; « scene » : `"frameEffect": "inverted"`). Celles que rien ne
distingue (« scene » et « book cover », toutes deux `inverted` et sans bordure) se séparent par
leurs numéros (voir « Plages de numéros »).

Traduire un article de Wizards :

- « 6–7 communes ; dans 1 booster sur 24, une carte X remplace une commune » : 6 communes, puis
  un emplacement « Commune ou X » de poids 23 et 1.
- Les cartes de base « from the main set » : `"printing": "main"`. Les variantes (« Dragon
  hoard card », « scene card »…) : `"printing": "variant"`, avec `border` ou `frameEffect`
  d'après ce que disent leurs fiches anglaises chez Scryfall (la source ne dit pas toujours la
  bordure, et un cadre qu'on croit bordé peut y être sans bordure).
- Plusieurs groupes de même attribut (toutes les rares variantes sans bordure d'un emplacement)
  peuvent être réunis : on additionne leurs pourcentages publiés.
- Des terrains rares à cadre spécial cités à part (« An LCARS shock land (1.4%) ») : vérifier sur
  les fiches s'ils sont la seule impression de leur carte dans l'extension (principaux) ou les
  variantes de terrains de l'extension principale. Dans Star Trek ce sont des variantes : un
  groupe `"printing": "variant"` borné à leurs numéros, à leur taux publié, et les terrains rares
  de l'extension restent avec les rares de base.
- « 60 commons » dans l'emplacement des communes et « 5 common dual lands » dans l'emplacement
  Terrain, quand les fiches comptent 59 communes hors terrains et 6 terrains communs : le
  terrain commun qui n'est pas bicolore est la soixantième commune. Une possibilité
  `"filter": "nonbasic-land"` bornée à son numéro, de poids 1/60 du taux des communes, dans
  chaque emplacement où sortent des communes ; les terrains bicolores de l'emplacement Terrain
  sont bornés aux leurs. C'est une déduction : le dire dans `notes`.
- Un taux non publié (« less than 1% », poids des cartes « scene » parmi les peu communes) est
  estimé au prorata du nombre de cartes, et signalé dans `notes`.
- « Brillante 20 % du temps » : chaque possibilité est dédoublée, 80 % non brillante et 20 %
  brillante.
- Le jeton recto verso n'est pas une carte du booster : il ne compte pas.

Une clé inconnue ou mal orthographiée est refusée, pas ignorée. Une carte n'apparaît pas deux
fois dans un même booster (hors cartes brillantes), même sous deux impressions différentes
(principale et variante) : quand la possibilité tirée n'a plus de carte neuve (un groupe d'une
seule variante, comme la commune Klingon de TRK, dont la carte ou sa version de base est déjà
sortie), une autre possibilité de l'emplacement est tirée à sa place, au prorata des poids. Le
tirage ne dépend pas de l'ordre dans lequel les cartes ont été chargées.

Jetons et cartes d'illustration ne sortent jamais. Aucune donnée Scryfall n'est rangée ici :
seulement des taux, des noms d'attributs et des numéros de collection.

Mesuré hors du dépôt le 24 décembre 2026, avec le code de l'appli sur les vraies fiches, 100 000
boosters simulés par profil : aucune impression réservée à un autre produit, aucune possibilité
vide, 14 cartes par booster. Spider-Man : 20,8 % des boosters contiennent une variante (20,7 %
au calcul), et dans l'emplacement rare les rares web-slinger, panel et scene sortent à 1,18 %,
2,00 % et 1,00 % (publiés : 1,2 %, 2,1 % et 1 %). The Hobbit et Star Trek : les mêmes boosters
qu'avant la règle, à graine égale. Détail dans `docs/versions/v0.5.0.md`.

Corriger une fiche change ce qu'une graine tire : un lot de scellé simulé ouvert avec l'ancienne
fiche garde ses cartes, mais ses boosters ne se rejouent en général plus à l'identique (l'appli
le dit alors : « Ces boosters ne peuvent plus être rouverts à l'identique »). Un lot dont aucun
tirage ne passait par ce qui a changé se rouvre comme avant, avec les mêmes cartes.
