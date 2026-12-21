# Fiches de style des extensions

Un fichier par extension, `ambiances/<code>.json` (le code Scryfall, en minuscules). Il habille
les écrans de l'extension : couleur du dégradé posé sur l'illustration du bandeau, couleurs de
l'écran, police du titre (une police libre livrée avec l'appli) et cartes représentatives.

Une fiche ne contient **aucune image** : seulement des couleurs, un nom de police et des numéros
de cartes. Les illustrations viennent de Scryfall au moment de l'affichage, avec leur crédit.

```json
{
  "set": "hob",
  "version": 1,
  "styles": [
    {
      "id": "comte",
      "label": "La Comté",
      "tone": "sombre",
      "gradient": [24, 52, 26],
      "background": "#121a0e",
      "title": "#f3d38a",
      "accent": "#d8b45a",
      "font": "cinzel"
    }
  ],
  "representatives": ["hob/271", "hob/1"]
}
```

- `styles` : un ou plusieurs styles (Final Fantasy en a deux : « Logo blanc » et « Menu de
  jeu »). Le premier sert par défaut ; la personne choisit dans le menu du bandeau.
- `gradient` : la couleur « r g b » du dégradé, posé depuis le bord du titre avec de la
  transparence : l'illustration reste visible à travers.
- `font` : `bangers`, `cinzel`, `michroma`, `oranienbaum` ou `marcellus-sc` (licence OFL).
- `shape` : forme des onglets, boutons et cadres : `cadre`, `pilule`, `net`, `menu` (fenêtres
  de menu de jeu vidéo) ou `comics`.
- `representatives` : les cartes les plus représentatives de l'extension, par clé
  « code/numéro », choisies à la main en regardant la galerie (les favorites qu'on y met avec
  l'étoile donnent une bonne liste). Vide : les terrains de l'extension servent.

- `ouverture` (facultatif) : l'ouverture signature des boosters de l'extension, celle que donnent
  le bouton « Ouvrir » et le toucher : `bd` (cases de bande dessinée, super-héros), `parchemin`
  (sceau brisé, fantasy), `cristal` (Final Fantasy), `dematerialisation` (téléportation,
  science-fiction) ou `cinq-couleurs` (par défaut).
- `motsCles` (facultatif) : noms de personnages, de lieux ou de vaisseaux qui évoquent
  l'extension (`["Bilbo", "Gandalf", "Smaug"]`). Une carte dont le nom en contient un (mot
  entier, sans tenir compte des majuscules ni des accents) illustre en priorité les sachets
  des boosters, et sort trois fois plus souvent parmi les cartes marquantes du bandeau. Sans
  mots, ceux du nom de l'extension servent (sans « the », « of », « Marvel's »…).

Une extension sans fiche prend un dégradé de sa couleur dominante, et ses terrains ; ses
boosters s'ouvrent en `cinq-couleurs`.
