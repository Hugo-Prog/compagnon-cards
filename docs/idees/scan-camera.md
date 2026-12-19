# Idée : ajouter ses cartes en les scannant avec la caméra (validée, v0.4.0)

Proposée par Hugo le 19 décembre 2026. Rien n'est codé : cette fiche pose les choix techniques.

## Le principe

Dans un lot, un bouton « Scanner » ouvre la caméra. On présente une carte : l'appli lit la ligne
en bas à gauche (numéro de collection, code d'extension, langue : « 123/286 · R · SPM · FR »),
retrouve la carte et l'affiche en miniature. Un toucher l'ajoute au lot, puis on passe à la
suivante. C'est la saisie par numéro, sans clavier.

On lit cette ligne plutôt que l'illustration : elle suffit pour retrouver la carte avec ce que
l'appli sait déjà faire (`findByCollectorNumber`, préfixe « MAR 12 » compris), et elle ne
demande aucune base d'images.

## Trois façons de lire le texte

| Solution                                                                          | Pour                                                                           | Contre                                                                                                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tesseract.js** (reconnaissance de texte dans le navigateur, licence Apache 2.0) | marche partout, hors ligne une fois chargé, aucune donnée ne quitte l'appareil | 3 à 5 Mo à charger la première fois (moteur et données de langue, servis par l'appli elle-même : la CSP interdit un autre site) ; quelques dixièmes de seconde par lecture |
| **TextDetector** (API du navigateur)                                              | rapide et léger                                                                | expérimental, absent d'iPhone et de la plupart des navigateurs                                                                                                             |
| Reconnaître l'illustration                                                        | marche même si la ligne est abîmée                                             | demande les images de toute l'extension et un calcul lourd : trop pour une appli gratuite et hors ligne                                                                    |

**Recommandation : Tesseract.js**, chargé seulement au premier scan (`import()` dynamique), puis
gardé par le service worker pour le hors ligne.

## Le déroulé prévu

1. Le joueur touche « Scanner » : l'appli demande la caméra (permission du navigateur ; il faut
   HTTPS, ce que GitHub Pages fournit).
2. Un cadre à l'écran montre où placer la ligne du bas de la carte. L'appli lit l'image toutes
   les demi-secondes, seulement dans ce cadre.
3. Quand la lecture donne un numéro connu, l'appli vibre (si le téléphone le permet) et montre
   la carte trouvée : « Ajouter » ou « Ce n'est pas elle ».
4. Les cartes ajoutées s'empilent en bas, avec « Annuler » sur la dernière, comme la saisie par
   numéro.

## Limites et règles

- Aucune image de la caméra n'est gardée ni envoyée : tout se passe sur l'appareil.
- Une carte sans ligne lisible (ancienne, abîmée, sous protège-carte brillant) : on retombe sur
  la saisie par numéro ou par nom.
- Les jetons et cartes d'une extension complémentaire se lisent aussi, grâce au code
  d'extension de la ligne.
- Tests : la lecture du texte est simulée ; on teste à part l'analyse de la ligne lue
  (« 123/286 R SPM FR » → numéro 123, extension SPM) avec de vraies variantes de format.

## Décisions (19 décembre 2026)

Hugo précise le besoin : il ne s'agit pas d'ajouter des cartes inconnues de l'appli, mais de
**remplir un lot plus vite**.

1. **Plusieurs cartes d'un coup** : on pose à plat 1, 10 ou 20 cartes, on prend une photo, et
   l'appli reconnaît chaque carte en la rapprochant des cartes de l'extension (et de ses
   extensions complémentaires), par son **nom** ou par sa **ligne du bas** (numéro, code
   d'extension).
2. **Rapport avant de valider** : la liste des cartes reconnues, chacune avec sa miniature et ce
   qui a été lu, pour vérifier les rapprochements, corriger ou retirer une ligne, puis tout
   ajouter au lot en une fois. Les zones de texte non reconnues sont signalées.
3. **Version** : v0.4.0, car c'est un outil du compagnon de table.

Conséquences sur la technique : on lit une **photo** (plus de lecture en continu), sur toute
l'image ; Tesseract.js reste la solution retenue, chargé au premier scan. Le rapprochement
(nom approché, numéro, code d'extension) est une fonction pure du domaine, testée sur des
lectures imparfaites écrites à la main.

## Réalisé (19 décembre 2026)

- **Domaine** (`src/domain/scan/card-scan.ts`) : noms cherchés à l'intérieur des lignes lues (une
  ligne peut traverser plusieurs cartes), avec une tolérance de 20 % de fautes ; numéros « 0012 M »
  ou « 123/286 R » associés au code d'extension lu juste en dessous, le plus proche
  horizontalement ; une carte vue par son nom et son numéro ne compte qu'une fois.
- **Lecteur** (`src/infrastructure/ocr/tesseract-reader.ts`) : Tesseract.js (Apache 2.0), moteur
  LSTM et données de l'anglais (modèle « best_int »), chargés au premier scan depuis `ocr/` ;
  photo réduite à 3 000 px de côté. Les fichiers viennent de node_modules au build
  (`ocr-assets.config.ts`), ne sont pas pré-chargés par le service worker, puis restent en cache.
- **Écran** : dans « Ajouter des cartes » d'un lot, « Scanner des cartes (photo) » ouvre l'appareil
  photo sur téléphone. Le rapport liste chaque carte (miniature, ce qui a été lu, « à vérifier »
  si seul un nom approché a été lu), avec une case et la quantité, puis « Ajouter N cartes au
  lot ». Les numéros lus sans carte sont signalés.
- **Essais** : sur une photo de synthèse de six cartes, les six sont reconnues par leur nom et
  leur numéro en un peu plus d'une seconde (test de bout en bout `e2e/scan.spec.ts`). Reste à
  essayer sur de vraies photos de Hugo : reflets, angle et éclairage pèsent beaucoup.
