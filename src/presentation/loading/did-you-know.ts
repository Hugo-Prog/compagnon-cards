import { seededRandom, shuffled } from '../../domain/recommendation/random';

/**
 * « Le savais-tu ? » : les phrases qui occupent l'attente d'un premier chargement. Des règles
 * de base, des conseils de limité et quelques faits sûrs, écrits ici, dans nos mots : aucune
 * citation, aucun texte repris d'une carte ou d'un livret de règles. Chaque phrase tient en
 * deux ou trois lignes sur un téléphone et se lit seule, sans la précédente.
 *
 * Pour en ajouter une : une seule idée, exacte selon les règles de base (une carte peut toujours
 * dire le contraire, c'est le jeu), rien d'incertain, et pas plus de `MAX_TIP_LENGTH` caractères.
 * Les espaces s'écrivent normalement : l'écran pose les insécables (`withNoBreakSpaces`).
 */
export const DID_YOU_KNOW: readonly string[] = [
  // Le début d'une partie
  'Une partie commence avec 20 points de vie et sept cartes en main.',
  'Le joueur qui commence ne pioche pas de carte à son tout premier tour.',
  'Main de départ décevante ? Mulligan : tu repioches sept cartes, puis tu en mets une sous ta bibliothèque par mulligan pris.',
  'Tu perds la partie à 0 point de vie, ou quand tu dois piocher dans une bibliothèque vide.',
  // Le tour
  'Tu ne peux jouer qu’un terrain par tour, et seulement pendant ton tour, sauf si une carte dit le contraire.',
  'À la fin de ton tour, s’il te reste plus de sept cartes en main, tu défausses le surplus.',
  'Un éphémère se lance même pendant le tour de l’adversaire. Un rituel, seulement pendant ta phase principale.',
  'Un terrain n’est pas un sort : le poser ne peut pas être contrecarré.',
  // Le combat
  'Une créature qui vient d’arriver ne peut ni attaquer ni utiliser ses capacités qui demandent de l’engager, sauf célérité.',
  'L’attaquant choisit quelles créatures attaquent ; le défenseur choisit lesquelles bloquent.',
  'Une créature engagée ne peut pas bloquer : attaquer, c’est aussi baisser sa garde.',
  'Les blessures s’effacent à la fin du tour : une créature qui a survécu repart comme neuve.',
  // Les mots-clés
  'Le vol : seules les créatures avec le vol ou la portée peuvent bloquer cette créature.',
  'La portée : la créature peut bloquer celles qui ont le vol.',
  'La vigilance : attaquer n’engage pas la créature, elle reste disponible pour bloquer.',
  'Le piétinement : même bloquée, la créature inflige ses blessures en trop au joueur qu’elle attaque.',
  'Le contact mortel : une seule blessure infligée à une créature suffit à la détruire.',
  'Le lien de vie : tu gagnes autant de points de vie que la créature inflige de blessures.',
  'L’initiative : la créature inflige ses blessures de combat avant celles qui ne l’ont pas.',
  'La célérité : la créature peut attaquer dès le tour où elle arrive.',
  'La menace : il faut au moins deux créatures pour bloquer celle-ci.',
  'Le flash : la carte se joue même pendant le tour de l’adversaire.',
  'La défense talismanique : les sorts et les capacités de tes adversaires ne peuvent pas cibler ce permanent.',
  'Indestructible : ni les blessures ni les effets qui « détruisent » n’en viennent à bout.',
  // Le limité
  'En scellé, un deck compte au moins 40 cartes. Mieux vaut s’en tenir à 40, dont environ 17 terrains.',
  'En limité, les terrains de base sont fournis à part : tu en ajoutes autant que ton deck en demande.',
  'En limité, la règle des quatre exemplaires ne s’applique pas : tu peux jouer tout ce que tu as ouvert.',
  'En scellé, les cartes que tu ne joues pas forment ta réserve : tu peux retoucher ton deck entre deux manches.',
  'La plupart des decks de limité jouent deux couleurs : le mana y est plus régulier qu’à trois.',
  'En limité, vise une quinzaine de créatures : ce sont elles qui font la différence sur la table.',
  'Une bonne courbe de mana : beaucoup de cartes à deux et trois manas, peu de cartes très chères.',
  'En limité, les sorts qui retirent une créature adverse sont précieux : garde-leur une place.',
  'En draft, chacun choisit une carte dans son booster, puis passe le reste à son voisin.',
  // Les cartes
  'Cinq types de terrain de base : plaine (blanc), île (bleu), marais (noir), montagne (rouge) et forêt (vert).',
  'La rareté se lit à la couleur du symbole d’extension : noir (commune), argent (inhabituelle), or (rare), orangé (mythique).',
  'Le nom de l’artiste est imprimé en bas de chaque carte.',
  'Un Play Booster contient 14 cartes de jeu, plus une carte hors jeu : un jeton, une carte d’art ou une publicité.',
  // Deux faits sûrs
  'Le jeu a été imaginé par Richard Garfield, un mathématicien, et publié pour la première fois en 1993.',
  'Le dos des cartes est le même depuis 1993.',
];

/** Longueur maximale d'une phrase : au-delà, elle dépasse trois lignes sur un petit téléphone. */
export const MAX_TIP_LENGTH = 125;

/**
 * La même phrase, avec les espaces insécables de la typographie française : avant « : », « ; »,
 * « ? », « ! » et à l'intérieur des guillemets. Sans elles, une ligne pouvait commencer par
 * « : » sur un téléphone.
 */
export function withNoBreakSpaces(text: string): string {
  return text.replace(/ (?=[:;?!»])/g, '\u00a0').replace(/« /g, '«\u00a0');
}

/**
 * L'ordre des phrases pour une attente : toutes les phrases, mélangées par une graine (la même
 * graine redonne le même ordre). Jamais deux fois la même à la suite, même quand la liste a
 * été lue en entier et reprend : toutes les phrases sont différentes.
 */
export function tipOrder(seed: string, tips: readonly string[] = DID_YOU_KNOW): string[] {
  return shuffled(tips, seededRandom(seed));
}

/** La phrase du rang donné : après la dernière, la liste reprend au début. */
export function tipAt(order: readonly string[], index: number): string {
  if (order.length === 0) return '';
  return order[((index % order.length) + order.length) % order.length] ?? '';
}
