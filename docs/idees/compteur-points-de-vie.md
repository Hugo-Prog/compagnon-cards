# Idée : un compteur de points de vie pour la partie (validée, v0.4.0)

Proposée par Hugo le 19 décembre 2026 : un compteur dans l'appli, personnalisé par extension et
par joueur (une personnalisation par côté). Rien n'est codé.

## Le principe

Un écran « Partie », téléphone posé à plat entre les deux joueurs :

- l'écran est coupé en deux ; la moitié du haut est retournée, pour l'adversaire assis en face ;
- chaque moitié affiche ses points de vie en très grand (20 au départ), avec de grandes zones
  « − » et « + » : un toucher pour 1 point, un appui long pour 5 ;
- au centre, un petit menu : nouvelle partie, qui commence (pile ou face, ou dé), marqueurs
  poison (pour Toxique et Infection), historique des changements (« −3, puis +2 ») pour vérifier
  un oubli ;
- l'écran reste allumé pendant la partie (Wake Lock du navigateur, s'il le permet).

## La personnalisation

- **Par côté** : chaque joueur choisit sa couleur (une couleur de mana, qui teinte sa moitié) et,
  s'il veut, un nom. Le choix est gardé sur l'appareil pour la partie suivante.
- **Par extension** : la partie se lance depuis un deck gardé ou une extension, et prend
  l'ambiance de l'extension (motif de fond, police des titres), comme le prévoit l'idée du thème
  par extension (`docs/idees/theme-par-extension.md`). Les deux idées se renforcent : les
  ambiances d'extension servent d'abord ici.
- Depuis un deck gardé, le côté du joueur reprend automatiquement les couleurs du deck.

## Ce que ça demande

- Domaine : l'état d'une partie en fonctions pures (points de vie, poison, historique), testé.
- Écran plein écran, sans menu, lisible de loin, utilisable à une main ; tout marche hors ligne.
- Accessibilité : chaque total est annoncé aux lecteurs d'écran ; « Animations réduites » coupe
  les effets.
- Aucune donnée Scryfall nécessaire : c'est la fonction la plus simple des trois nouvelles idées.

## Décisions (19 décembre 2026)

1. **À deux pour l'instant** ; à quatre peut-être plus tard. Le domaine garde une liste de
   joueurs, pour ne pas fermer la porte.
2. **Pile ou face et dé dans le même écran** : oui, en option (on peut avoir un dé physique),
   mais la fonction est là.
3. **Pas de main de départ conseillée sur l'écran de partie** : en partie réelle, les deux
   joueurs la verraient. À garder pour les modes virtuels contre l'IA, et pour l'écran d'un
   deck, où des conseils de bonnes mains de départ seraient utiles avant la partie.

## Mise en page retenue (19 décembre 2026)

Hugo a envoyé une capture d'un compteur qu'il aime. Ce qu'on en garde, en restant original :

- **Deux moitiés plein écran**, celle du haut retournée pour l'adversaire. Dans chacune : un très
  grand total en chiffres étroits, le nom du joueur sur son bord, et à côté l'historique de ses
  changements (l'ancien total barré, puis le changement en rouge ou en vert).
- **+ et −** : deux petits ronds empilés sur le côté. Toute la moitié haute de la zone ajoute un
  point, toute la moitié basse en retire un ; **un appui long répète** (un pas toutes les
  120 ms), ce qui remplace les anciens boutons ±5.
- **Pile ou face et dé** : deux boutons ronds avec une icône (pièce, dé), dans l'angle gauche de
  la ligne de partage. Le résultat s'affiche au milieu, lisible des deux côtés (le texte est écrit
  à l'endroit pour chacun ; une face de dé se lit dans les deux sens). Le toucher le referme. Le
  dé à 20 faces reste dans le menu.
- **Annuler et Menu** dans un bandeau discret en bas.
- **Manches** : quand un joueur a perdu, « Manche suivante » donne le point à l'autre et remet
  tout le monde à 20. Le score des manches apparaît au milieu dès la première manche gagnée.
- **Une illustration d'extension en fond, par joueur** (demande de Hugo) : chaque joueur choisit
  l'extension de son deck dans le menu (« Extension de son deck »), et la partie lancée depuis un
  deck la prend toute seule pour le joueur du bas. Spider-Man : une ville de bande dessinée la
  nuit, une lune, une toile dans le coin. Star Trek : l'espace, une nébuleuse, une planète à
  anneau, le cadre d'un écran de passerelle. Une autre extension : la couleur du joueur seule.
- **Ces illustrations sont dessinées par nous, en SVG** : pas d'image de carte (les règles de
  Scryfall interdisent de les assombrir ou de les filtrer, et `art_crop` demande d'afficher
  l'artiste), et rien des œuvres d'origine (personnages, logos, vaisseaux, costumes : Marvel et
  Paramount ne sont pas couverts par la politique des contenus de fans de Wizards). Elles restent
  nocturnes en mode clair, avec un texte clair, et la couleur du joueur en liseré sur son bord.
  Faites de calques, elles tiennent sur un téléphone comme sur un écran large.
- **Ton image de fond** (19 décembre 2026) : Hugo voulait de vraies illustrations Spider-Man et
  Star Trek. Celles qu'il a trouvées montrent des personnages, un vaisseau ou un logo de Marvel
  et de Paramount : l'appli, publique, ne peut pas les contenir. Dans le menu, pour chaque
  extension, « Choisir une image sur l'appareil » prend n'importe quelle image du téléphone et
  ouvre le **recadrage** : un cadre aux proportions d'une moitié d'écran de joueur, où l'on fait
  glisser l'image et où l'on zoome (deux doigts, molette, curseur, touches + et −), avec un total
  en surimpression pour juger de la lisibilité. On y choisit aussi **l'extension** de l'image,
  préréglée sur celle du joueur (l'appli ne peut pas deviner l'extension d'une image quelconque).
  L'image recadrée est enregistrée à la taille réelle de la moitié d'écran (1 600 pixels au plus,
  WebP), dans IndexedDB sur cet appareil seulement, jamais envoyée ni mise dans le dépôt. Elle
  sert de fond, **grisée** (luminosité 55 %, couleurs un peu éteintes), à toutes les parties de
  cette extension, pour les deux joueurs. « Reprendre le dessin » revient à notre illustration.
- **Fond tiré des cartes de l'extension** (20 décembre 2026) : dans le menu, chaque joueur choisit
  l'extension de son deck parmi toutes les extensions (les siennes d'abord) ; une partie lancée
  depuis un deck la prend toute seule. Une carte de cette extension est tirée au hasard, nouvelle
  à chaque partie et à chaque manche (« Autre carte » en tire une autre). Les cartes viennent du
  cache de l'appli : aucun appel de plus à Scryfall, et tout marche hors ligne.
  - **Extension classique** : l'illustration seule (`art_crop`) de la carte couvre la moitié du
    joueur, intacte, sous un dégradé sombre (exception décidée par Hugo et notée dans CLAUDE.md).
    Un crédit, en bas à droite, donne la carte, l'artiste et « ™ & © Wizards of the Coast » ; il
    ouvre la carte en grand. Le total a un contour sombre, l'historique et le nom des pastilles.
  - **Universes Beyond** : d'abord la carte vedette (la carte entière, posée de biais), puis,
    sur décision de Hugo du 20 décembre 2026 (notée dans CLAUDE.md), l'illustration seule comme
    pour une extension classique. Le crédit nomme alors aussi les ayants droit : « ™ & © Marvel »
    pour Spider-Man, « ™ & © CBS Studios Inc. » pour Star Trek, « ™ & © leurs ayants droit »
    sinon, puis Wizards of the Coast. Si Wizards demandait le retrait (point 3 de sa politique des
    contenus de fans : la propriété d'autrui), on reviendrait à la carte entière.
  - **Carte vedette** : gardée pour une carte dont l'artiste est inconnu (la carte entière,
    intacte, de biais, avec un halo autour) ; un toucher l'ouvre en grand.
  - Les cartes de l'extension elle-même passent avant celles de ses feuilles bonus.

## Galerie, favorites, menu compact et grand écran (20 décembre 2026)

Retour de Hugo après essai : joli sur téléphone, très laid sur un grand écran de PC, menu trop
envahissant, et l'envie de choisir les illustrations.

- **Quelle carte au hasard** : d'abord les **favorites** de l'extension (marquées d'une étoile
  dans la galerie, gardées sur l'appareil par extension) ; sans favorites, les cartes
  **emblématiques** (rares, mythiques ou légendaires, souvent les illustrations les plus
  marquantes), s'il y en a au moins six ; sinon toutes. Deviner une « jolie » illustration est
  impossible : les favorites laissent la personne décider.
- **Choisir une illustration précise** : dans le menu, l'**aperçu** du fond de chaque joueur
  (vignette, nom de la carte, artiste) ouvre la **galerie** de toutes les illustrations de son
  extension. Toucher une vignette la met en fond tout de suite, et elle reste d'une partie à
  l'autre ; « Au hasard » (le dé de l'aperçu, ou le bouton de la galerie) revient au tirage.
  Vignettes selon les règles : l'illustration seule d'une carte classique, avec son artiste et le
  copyright ; la carte entière pour Universes Beyond. Les images se chargent au fil du défilement.
- **Menu compact** : sur téléphone, il ne couvre qu'une moitié (celle d'en haut ; celle d'en bas
  quand on règle le fond du joueur d'en haut), pour voir l'autre moitié changer en direct. Sur un
  grand écran, c'est un panneau sur le côté. Nom et couleur tiennent sur une ligne, l'historique
  est replié.
- **Grand écran** : quand une moitié est très large (plus de 1,9 fois plus large que haute),
  l'illustration n'est plus étirée sur toute la largeur. Elle reste centrée, à une largeur proche
  de sa forme d'origine, nette, et le dégradé sombre la fond dans le noir sur ses côtés.
