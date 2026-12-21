/**
 * Une carte, réduite aux champs utiles à l'appli (sous-ensemble d'une carte Scryfall).
 * Les champs « printed… » portent le texte imprimé dans la langue de la carte (français
 * quand l'impression existe) ; les autres sont le texte de référence (Oracle, en anglais).
 */

export type Color = 'W' | 'U' | 'B' | 'R' | 'G';

export const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic' | 'special' | 'bonus';

export interface CardImages {
  small: string;
  normal: string;
  artCrop: string;
}

/** Une face d'une carte recto verso (ou d'une carte partagée, à double face…). */
export interface CardFace {
  name: string;
  printedName?: string | undefined;
  manaCost?: string | undefined;
  typeLine: string;
  printedTypeLine?: string | undefined;
  oracleText?: string | undefined;
  printedText?: string | undefined;
  power?: string | undefined;
  toughness?: string | undefined;
  loyalty?: string | undefined;
  defense?: string | undefined;
  images?: CardImages | undefined;
}

export interface Card {
  /** Identifiant Scryfall de cette impression. */
  id: string;
  oracleId?: string | undefined;
  /** Code de l'extension, en minuscules. */
  set: string;
  collectorNumber: string;
  /** Langue de l'impression retenue (« fr » ou « en »). */
  lang: string;
  /** Nom de référence, en anglais. */
  name: string;
  /** Nom imprimé dans la langue de la carte. */
  printedName?: string | undefined;
  /**
   * Nom de collection, imprimé en gros sur certaines cartes « réhabillées » (Universes
   * Beyond, feuilles bonus) : « Doc Ock, armé et dangereux » sur une carte Lorthos.
   * Le nom de jeu (celui des règles) reste `printedName` / `name`.
   */
  flavorName?: string | undefined;
  manaCost?: string | undefined;
  /** Valeur de mana (coût converti). */
  cmc: number;
  colors: Color[];
  colorIdentity: Color[];
  /** Ligne de type de référence, en anglais (utilisée par les filtres). */
  typeLine: string;
  printedTypeLine?: string | undefined;
  oracleText?: string | undefined;
  printedText?: string | undefined;
  power?: string | undefined;
  toughness?: string | undefined;
  loyalty?: string | undefined;
  defense?: string | undefined;
  /** Mots-clés de la carte, en anglais (« Flying », « Trample »…). */
  keywords: string[];
  rarity: Rarity;
  /** Vrai si la carte peut sortir d'un booster. */
  booster: boolean;
  artist?: string | undefined;
  /**
   * Marque de sécurité imprimée (« oval », « triangle »…). Le triangle signale une carte
   * Universes Beyond (Marvel, Star Trek…). Absente des cartes gardées avant la v0.4.
   */
  securityStamp?: string | undefined;
  /** Couleur de la bordure (« black », « borderless »…). */
  borderColor?: string | undefined;
  /** Vrai si l'illustration couvre toute la carte. */
  fullArt?: boolean | undefined;
  /**
   * Même œuvre pour plusieurs impressions (variantes, réimpressions) : l'illustration_id de
   * Scryfall. Absent des cartes gardées avant son ajout.
   */
  illustrationId?: string | undefined;
  /**
   * Vrai si Scryfall marque la carte comme un moment clé de l'histoire de son extension
   * (`story_spotlight`). Faux par défaut ; absent des cartes gardées avant son ajout
   * (21 décembre 2026) : on ne sait alors pas si elle en est une.
   */
  storySpotlight?: boolean | undefined;
  /** Disposition Scryfall (« normal », « transform », « modal_dfc », « split »…). */
  layout: string;
  /** Images de la carte ; absentes pour une carte recto verso (images par face). */
  images?: CardImages | undefined;
  faces?: CardFace[] | undefined;
}

/**
 * Numéro de collection à afficher dans une extension : « 12 » pour une carte de
 * l'extension, « MAR 12 » pour une carte d'une extension bonus.
 */
export function collectorLabel(
  card: Pick<Card, 'set' | 'collectorNumber'>,
  mainSet: string,
): string {
  return card.set.toLowerCase() === mainSet.toLowerCase()
    ? card.collectorNumber
    : `${card.set.toUpperCase()} ${card.collectorNumber}`;
}

/**
 * Nom à afficher : le nom de collection s'il existe (celui que le joueur lit en gros
 * sur sa carte), sinon le nom imprimé (français), sinon le nom de référence.
 */
export function displayName(
  card: Pick<Card, 'name' | 'printedName'> & { flavorName?: string | undefined },
): string {
  return card.flavorName ?? card.printedName ?? card.name;
}

/** Nom de jeu (celui des règles), quand la carte affiche un nom de collection. */
export function gameName(
  card: Pick<Card, 'name' | 'printedName' | 'flavorName'>,
): string | undefined {
  return card.flavorName === undefined ? undefined : (card.printedName ?? card.name);
}

/** Images de la face visible : celles de la carte, sinon celles de sa première face. */
export function frontImages(card: Card): CardImages | undefined {
  return card.images ?? card.faces?.[0]?.images;
}

/**
 * Ligne de type de la face avant (en anglais) : celle qui range une carte recto verso
 * (une carte « sort // terrain » se range avec les sorts).
 */
export function frontTypeLine(card: Pick<Card, 'typeLine' | 'faces'>): string {
  return card.faces?.[0]?.typeLine ?? card.typeLine.split(' // ')[0] ?? '';
}

/** Cartes qui illustrent un moment clé de l'histoire de leur extension, dans leur ordre. */
export function storyCards(cards: readonly Card[]): Card[] {
  return cards.filter((card) => card.storySpotlight === true);
}

/**
 * Vrai si l'on ne sait pas quelles cartes racontent l'histoire : au moins une carte ne porte
 * pas l'information (gardée en cache avant son ajout). Une seule suffit, car les cartes d'une
 * extension bonus, rangées sous leur propre code, peuvent avoir été renouvelées sans celles
 * de l'extension principale.
 */
export function lacksStoryInfo(cards: readonly Card[]): boolean {
  return cards.some((card) => card.storySpotlight === undefined);
}

/**
 * Images entières de toutes les faces visibles d'une carte : la carte elle-même, ou chacune
 * des faces d'une carte recto verso.
 */
export function allFaceImages(card: Card): CardImages[] {
  if (card.images) return [card.images];
  return (card.faces ?? []).flatMap((face) => (face.images ? [face.images] : []));
}

/** Mises en page Scryfall des cartes qui ne se jouent pas dans un deck. */
const EXTRA_LAYOUTS = new Set(['token', 'double_faced_token', 'emblem', 'art_series']);

/**
 * Jeton, emblème ou carte d'illustration : une carte annexe, glissée dans les boosters, que
 * d'autres cartes créent ou rappellent. Elle ne compte pas parmi les 40 cartes d'un deck.
 */
export function isToken(card: Pick<Card, 'layout' | 'typeLine'>): boolean {
  return EXTRA_LAYOUTS.has(card.layout) || /\b(Token|Emblem)\b/.test(card.typeLine);
}
