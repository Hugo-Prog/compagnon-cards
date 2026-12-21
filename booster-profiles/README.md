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
  "notes": "Taux des cartes sans bordure non publiés : estimés au prorata du nombre de cartes.",
  "slots": [
    {
      "label": "Rare ou mythique",
      "count": 1,
      "options": [
        { "weight": 84, "rarity": ["rare"], "border": "bordered" },
        { "weight": 12, "rarity": ["mythic"], "border": "bordered" },
        { "weight": 4, "rarity": ["rare", "mythic"], "border": "borderless" }
      ]
    },
    {
      "label": "Terrain",
      "count": 1,
      "options": [
        { "weight": 40, "rarity": ["common"], "filter": "nonbasic-land" },
        { "weight": 10, "rarity": ["common"], "filter": "nonbasic-land", "foil": true },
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
  regroupements, variantes que les attributs ne distinguent pas).
- `slots` : les emplacements du booster, dans l'ordre ; `count` : combien de cartes.
- `options` : ce qui peut sortir, au prorata de `weight` (strictement positif). Une possibilité
  est un groupe de cartes ; la carte est tirée au hasard dans le groupe. Les poids peuvent être
  les pourcentages publiés (`83.7`) : seul leur rapport compte.
- `rarity` (facultatif) : raretés admises, parmi `common`, `uncommon`, `rare`, `mythic`,
  `special`, `bonus`.
- `filter` (facultatif) : `basic-land`, `nonbasic-land`, `land` ou `nonland`.
- `foil` (facultatif) : carte brillante.
- `border` (facultatif) : `borderless` pour les seules cartes sans bordure (variantes
  « scene », « panel »…), `bordered` pour toutes les autres, y compris celles dont la bordure
  n'est pas connue (cartes gardées avant la v0.4).
- `fullArt` (facultatif) : `true` pour les seules cartes à illustration intégrale (terrains de
  base « full art »), `false` pour les autres (attribut inconnu compris).
- `set` (facultatif) : extension d'une feuille bonus ou de cartes invitées, si ce n'est pas celle
  du profil. Ses cartes doivent être chargées avec celles de l'extension du profil.
- `collectorNumbers` (facultatif) : plage de numéros de collection admis, par exemple
  `{ "from": 1, "to": 271 }`. Elle retient la part d'une feuille partagée entre plusieurs
  extensions, ou écarte des variantes quand leurs numéros sont sûrs.

Les variantes d'impression se décrivent de préférence par leurs **attributs** (`border`,
`fullArt`) plutôt que par leurs numéros : l'appli fait elle-même le lien avec les cartes
chargées, et la fiche n'a besoin d'aucune donnée Scryfall.

Limite : une variante à cadre particulier qui garde sa bordure (cadre « Dragon hoard »,
« LCARS »…) ne se distingue pas de la carte de base par ces attributs. Elle s'ajoute à son
groupe et y sort au même taux que les cartes de base, souvent bien plus que publié : l'écart
est chiffré dans `notes`.

Traduire un article de Wizards :

- « 6–7 communes ; dans 1 booster sur 24, une carte X remplace une commune » : 6 communes, puis
  un emplacement « Commune ou X » de poids 23 et 1.
- Plusieurs groupes de même attribut (toutes les rares sans bordure d'un emplacement) peuvent
  être réunis : on additionne leurs pourcentages publiés.
- Des terrains rares d'une autre provenance mêlés aux rares (terrains choc à cadre spécial…) :
  `"filter": "nonland"` sur le groupe des rares, et un groupe `"filter": "nonbasic-land"` à
  part, qui reçoit leur taux publié plus la part des terrains rares de l'extension.
- Un taux non publié (« less than 1% », poids des cartes « scene » parmi les peu communes) est
  estimé au prorata du nombre de cartes, et signalé dans `notes`.
- « Brillante 20 % du temps » : chaque possibilité est dédoublée, 80 % non brillante et 20 %
  brillante.
- Le jeton recto verso n'est pas une carte du booster : il ne compte pas.

Une clé inconnue ou mal orthographiée est refusée, pas ignorée. Une carte n'apparaît pas deux
fois dans un même booster (hors cartes brillantes), même sous deux impressions différentes, et
le tirage ne dépend pas de l'ordre dans lequel les cartes ont été chargées.

Seules les cartes que Scryfall marque `booster: true` peuvent sortir ; jetons et cartes
d'illustration jamais. Aucune donnée Scryfall n'est rangée ici : seulement des taux.
