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
  _Abandonné depuis_ : ces dessins ont été remplacés par les illustrations des cartes (voir plus
  bas), puis retirés du code le 21 décembre 2026 avec les anciennes ambiances « toile » et
  « cosmos ». Sans image ni illustration de carte, la moitié garde la couleur du joueur seule.
- **Ces illustrations sont dessinées par nous, en SVG** : pas d'image de carte (les règles de
  Scryfall interdisent de les assombrir ou de les filtrer, et `art_crop` demande d'afficher
  l'artiste), et rien des œuvres d'origine (personnages, logos, vaisseaux, costumes : Marvel et
  Paramount ne sont pas couverts par la politique des contenus de fans de Wizards). Elles restent
  nocturnes en mode clair, avec un texte clair, et la couleur du joueur en liseré sur son bord.
  Faites de calques, elles tenaient sur un téléphone comme sur un écran large (retirées depuis :
  voir ci-dessus).
- **Ton image de fond** (19 décembre 2026) : Hugo voulait de vraies illustrations Spider-Man et
  Star Trek. Celles qu'il a trouvées montrent des personnages, un vaisseau ou un logo de Marvel
  et de Paramount : l'appli, publique, ne peut pas les contenir. Dans le menu, pour chaque
  extension, « Choisir une image sur l'appareil » prend n'importe quelle image du téléphone et
  ouvre le **recadrage** : un cadre aux proportions d'une moitié d'écran de joueur, où l'on fait
  glisser l'image et où l'on zoome (deux doigts, molette, curseur, touches + et −), avec un total
  en surimpression pour juger de la lisibilité. L'image est gardée pour **l'extension du joueur**
  (depuis le 20 décembre 2026, n'importe quelle extension, sous son code ; une image gardée avant
  sous une ambiance est rangée sous le code de l'extension par la version 8 de la base : « toile »
  devient « spm », « cosmos » devient « trk », sauf si l'extension a déjà sa propre image, qui est
  alors gardée). Elle vaut pour tous les
  écrans de cette extension (module commun `src/presentation/backdrop/`).
  L'image recadrée est enregistrée à la taille réelle de la moitié d'écran (1 600 pixels au plus,
  WebP), dans IndexedDB sur cet appareil seulement, jamais envoyée ni mise dans le dépôt. Elle
  sert de fond, **grisée** (luminosité 55 %, couleurs un peu éteintes), à toutes les parties de
  cette extension, pour les deux joueurs. « Reprendre le dessin » revenait à notre illustration
  (remplacé depuis par « Retirer mon image », voir plus bas).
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
    pour une extension classique. Le crédit nomme alors aussi l'ayant droit de la licence
    (« © MARVEL », « ™ & © CBS Studios Inc. », « © SQUARE ENIX »…, liste et sources dans
    `docs/ayants-droit.md`), ou « © leurs ayants droit respectifs » s'il n'est pas connu, puis
    Wizards of the Coast. Si Wizards demandait le retrait (point 3 de sa politique des
    contenus de fans : la propriété d'autrui), on reviendrait à la carte entière.
  - **Carte vedette** : gardée pour une carte dont l'artiste est inconnu (la carte entière,
    intacte, de biais, avec un halo autour) ; un toucher l'ouvre en grand.
  - Les cartes de l'extension elle-même passent avant celles de ses feuilles bonus.

## Galerie, favorites, menu compact et grand écran (20 décembre 2026)

Retour de Hugo après essai : joli sur téléphone, très laid sur un grand écran de PC, menu trop
envahissant, et l'envie de choisir les illustrations.

- **Quelle carte au hasard** : d'abord les **favorites** de l'extension (marquées d'une étoile,
  gardées sur l'appareil, par extension) ; sans favorites, les cartes **emblématiques** (rares,
  mythiques, légendaires, sans bordure ou pleine image : souvent les illustrations les plus
  marquantes), s'il y en a au moins six ; sinon toutes. Deviner une « jolie » illustration est
  impossible : les favorites laissent la personne décider. Le menu dit d'où vient le tirage
  (« Au hasard parmi tes favorites (3) », « … parmi les rares, mythiques et légendaires »…).
  Une même illustration imprimée plusieurs fois ne compte qu'une fois.
- **Choisir une illustration précise** : dans les réglages d'un joueur, l'**aperçu** de son fond
  (la carte en petit, son nom, l'artiste) ouvre la **galerie** de toutes les illustrations de son
  extension, emblématiques d'abord, avec un filtre « Favorites » et une recherche par nom. Toucher
  une carte la met en fond tout de suite (la moitié du joueur reste visible : on voit le
  résultat) ; elle reste alors d'une partie à l'autre. « Au hasard » (qui remplace « Autre
  carte ») revient au tirage. La carte choisie et les favorites sont rangées par extension et
  numéro de collection, pas par l'identifiant de l'impression, qui change quand l'impression
  française arrive sur Scryfall.
- **Les cartes de la galerie et des aperçus sont montrées entières**, en petit (le format
  `small`, déjà gardé hors ligne), jamais rognées : leur artiste et leur copyright restent
  lisibles sur la carte elle-même, Universes Beyond compris. L'étoile et l'anneau de la carte en
  fond sont posés autour de la carte, jamais dessus.
- **Menu compact, en trois vues** : l'accueil (nouvelle partie, dé à 20 faces, poison, une ligne
  par joueur, historique replié, quitter), les réglages d'un joueur (extension, fond, image,
  nom, couleur), puis sa galerie. Sur téléphone, il couvre exactement une moitié : jamais celle
  du joueur qu'on règle (celle d'en bas quand on règle le joueur d'en haut). En paysage (écran
  plus large que haut, 34rem au moins), c'est une colonne à côté de la partie, qui la pousse au
  lieu de la recouvrir : une illustration n'est jamais visible sans son crédit. Échap revient
  d'une vue en arrière, puis ferme le menu.
- **Grand écran** : quand une moitié est au moins 1,75 fois plus large que haute, l'illustration
  n'est plus étirée sur toute la largeur (un `art_crop` ne fait qu'environ 626 pixels de large :
  étiré, il devenait flou). Elle garde au plus 1,75 fois la hauteur de la moitié (entre 36 et
  60rem), au centre, et ses bords se fondent dans la nuit, à peine teintée de la couleur du
  joueur, par un dégradé posé par-dessus : ni masque, ni flou, l'image reste intacte. Les + et −,
  l'historique, le nom et le crédit suivent l'illustration ; la pièce et le dé se rapprochent du
  score, au milieu.
- **Moitié basse** (téléphone en paysage) : le nom passe à gauche et le crédit prend la largeur
  restante, pour ne jamais toucher le total.
- **Ton image** passe avant les cartes : tant qu'elle est là, le choix des cartes attend (le menu
  le dit), et aucun crédit de carte ne s'affiche par-dessus. « Retirer mon image » (qui remplace
  « Reprendre le dessin ») rend le fond aux cartes.
- **Cartes indisponibles** (hors ligne, extension jamais ouverte) : le menu le dit, avec
  « Réessayer ».
- La mention « Contenu de fan non officiel » reste visible en petit dans le bandeau, et en entier
  dans le menu.
