/*
 * Le nom d'une extension dans un bloc de l'écran Extensions. Un nom trop long y prendrait toute
 * la place de l'illustration : il a une longueur limite (décision de Hugo, 24 décembre 2026) et
 * une taille qui baisse par paliers. Le nom entier reste donné par le lien du bloc (lecteurs
 * d'écran) et, s'il est coupé, par son infobulle.
 */

/**
 * Longueur limite d'un nom montré dans un bloc, en caractères. 60 : ce qui tient sur deux lignes
 * dans une tuile de 352 px, réduit de 15 % (trois dans un bloc plus étroit ou une police large).
 * Aucune des 1 070 extensions de la liste du 22 décembre 2026 n'est coupée : la plus longue fait
 * 54 caractères, et 44 parmi celles montrées d'office. La limite protège d'un nom à venir.
 */
export const MAX_SET_NAME = 60;

/** Une espace insécable avant « : », « ; », « ! » et « ? » : le signe ne passe pas seul à la ligne. */
const bind = (text: string) => text.replace(/ (?=[:;!?])/gu, '\u00a0');

/** Le nom, coupé à la fin d'un mot par « … » s'il dépasse la limite (« … » compris). */
export function shortSetName(name: string, max: number = MAX_SET_NAME): string {
  const letters = Array.from(name.trim());
  if (letters.length <= max) return bind(letters.join(''));
  const cut = letters.slice(0, max - 1).join('');
  // Le caractère qui suit dit si la coupe tombe en fin de mot ; sinon, on remonte au mot d'avant.
  const lastSpace = /\s/u.test(letters[max - 1] ?? '') ? cut.length : cut.search(/\s\S*$/u);
  // Un seul mot démesuré : coupé net.
  const kept = lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
  return `${bind(kept.replace(/[\s:,;.–—-]+$/u, ''))}…`;
}

/** La taille du nom dans son bloc : entière, puis deux paliers (−15 % et −28 %). */
export type SetNameSize = 'entiere' | 'reduite' | 'petite';

/** La forme du bloc où s'écrit le nom : un bandeau lui laisse moins de place qu'une tuile. */
export type SetNameRoom = 'tuile' | 'bandeau';

/** Jusqu'où le premier palier tient sur deux lignes, dans un bloc de 352 px (maquette v20). */
const REDUCED_UP_TO: Record<SetNameRoom, number> = { tuile: 60, bandeau: 46 };

/**
 * Le palier d'un nom, d'après la place qu'il demande : son nombre de caractères, multiplié par la
 * largeur de sa police (`width`, 1 pour le romain des titres). Calculé d'avance plutôt que mesuré
 * à l'écran : des centaines de blocs s'affichent d'un coup, sans que rien ne bouge ensuite.
 */
export function setNameSize(name: string, width = 1, room: SetNameRoom = 'tuile'): SetNameSize {
  const needed = Array.from(name).length * width;
  if (needed <= 34) return 'entiere';
  return needed <= REDUCED_UP_TO[room] ? 'reduite' : 'petite';
}
