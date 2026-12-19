# Idée : un thème par extension (à valider)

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

## Questions pour Hugo

1. Par quelle extension commencer, pour un premier essai ?
2. Ambiance seulement à l'intérieur d'une extension, ou aussi sur l'accueil quand on vient d'en
   ouvrir une ?
3. Le thème de l'extension remplace-t-il complètement Nuit arcane ou Parchemin, ou seulement
   la police, le motif et la couleur des lueurs ?
