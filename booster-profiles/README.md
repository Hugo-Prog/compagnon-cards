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
  "slots": [
    {
      "label": "Rare ou mythique",
      "count": 1,
      "options": [
        { "weight": 7, "rarity": ["rare"] },
        { "weight": 1, "rarity": ["mythic"] }
      ]
    }
  ]
}
```

- `slots` : les emplacements du booster, dans l'ordre ; `count` : combien de cartes.
- `options` : ce qui peut sortir, au prorata de `weight` (strictement positif).
- `rarity` (facultatif) : raretés admises, parmi `common`, `uncommon`, `rare`, `mythic`,
  `special`, `bonus`.
- `filter` (facultatif) : `basic-land`, `nonbasic-land`, `land` ou `nonland`.
- `foil` (facultatif) : carte brillante.
- `set` (facultatif) : extension d'une feuille bonus, si ce n'est pas celle du profil.

Seules les cartes que Scryfall marque `booster: true` peuvent sortir ; jetons et cartes
d'illustration jamais. Aucune donnée Scryfall n'est rangée ici : seulement des taux.
