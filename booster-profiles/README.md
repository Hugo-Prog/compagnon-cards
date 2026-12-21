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
  variantes de taux différents réunies dans un groupe, cartes que les attributs ne distinguent
  pas).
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
- `fullArt` (facultatif) : `true` pour les seules cartes à illustration intégrale (terrains de
  base « full art »), `false` pour les autres (attribut inconnu compris).
- `set` (facultatif) : extension d'une feuille bonus ou de cartes invitées, si ce n'est pas celle
  du profil. Ses cartes doivent être chargées avec celles de l'extension du profil.
- `collectorNumbers` (facultatif) : plage de numéros de collection admis, par exemple
  `{ "from": 1, "to": 271 }`. Elle retient la part d'une feuille partagée entre plusieurs
  extensions ; pour écarter les variantes, `printing` suffit.

Les variantes d'impression se décrivent par leurs **attributs** (`printing`, `border`,
`fullArt`) plutôt que par leurs numéros : l'appli fait elle-même le lien avec les cartes
chargées, et la fiche n'a besoin d'aucune donnée Scryfall ni d'aucun numéro vérifié à la main.

Seules sortent les cartes que Scryfall marque « dans les boosters » (`booster`), jamais un
jeton. Deux précautions, parce que cette marque peut manquer sur une extension récente :

- une carte vue en français est marquée dès que l'une de ses deux impressions (anglaise ou
  française) l'est : la marque tient au numéro de collection, pas à la langue ;
- si **aucune** carte (hors jetons) d'une extension n'est marquée, toutes ses cartes comptent,
  cartes réservées aux Collector Boosters comprises (elles rejoignent les groupes que décrivent
  les `notes` de la fiche). La règle vaut extension par extension, feuille bonus comprise.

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

Une carte qui n'existe dans l'extension qu'en version sans bordure (la version principale de
Spectacular Spider-Man) est donc principale : elle sort avec les cartes de base, pas avec les
variantes. Une variante à cadre particulier qui garde sa bordure (« Dragon hoard », « LCARS »)
se range avec `"printing": "variant", "border": "bordered"` et sort à son propre taux, sans
s'ajouter aux cartes de base : une rare qui a une variante ne sort pas deux fois plus souvent
qu'une autre. Plusieurs sortes de variantes de même bordure (« Dragon hoard » et « book cover »)
restent tirées au même taux dans leur groupe : l'écart éventuel est chiffré dans `notes`.

Traduire un article de Wizards :

- « 6–7 communes ; dans 1 booster sur 24, une carte X remplace une commune » : 6 communes, puis
  un emplacement « Commune ou X » de poids 23 et 1.
- Les cartes de base « from the main set » : `"printing": "main"`. Les variantes (« Dragon
  hoard card », « scene card »…) : `"printing": "variant"`, avec `border` quand la source les
  dit sans bordure ou à cadre avec bordure.
- Plusieurs groupes de même attribut (toutes les rares variantes sans bordure d'un emplacement)
  peuvent être réunis : on additionne leurs pourcentages publiés.
- Des terrains rares d'une autre provenance mêlés aux rares (terrains choc à cadre spécial, seule
  impression de leur carte dans l'extension, donc principaux) :
  `"filter": "nonland"` sur le groupe des rares, et un groupe `"filter": "nonbasic-land"` à
  part, qui reçoit leur taux publié plus la part des terrains rares de l'extension.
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

Seules les cartes que Scryfall marque `booster: true` peuvent sortir ; jetons et cartes
d'illustration jamais. Aucune donnée Scryfall n'est rangée ici : seulement des taux.
