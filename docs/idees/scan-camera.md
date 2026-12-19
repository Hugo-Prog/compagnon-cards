# Idée : ajouter ses cartes en les scannant avec la caméra (à valider)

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

## Questions pour Hugo

1. Acceptes-tu ce premier chargement de 3 à 5 Mo, une seule fois, au premier scan ?
2. Ajout automatique dès qu'une carte est reconnue, ou toujours une confirmation ?
3. Dans quelle version : avant ou après les boosters simulés ?
