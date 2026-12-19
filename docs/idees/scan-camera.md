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
