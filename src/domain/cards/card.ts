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

/** Nom à afficher : le nom imprimé (français) s'il existe, sinon le nom de référence. */
export function displayName(card: Pick<Card, 'name' | 'printedName'>): string {
  return card.printedName ?? card.name;
}

/** Images de la face visible : celles de la carte, sinon celles de sa première face. */
export function frontImages(card: Card): CardImages | undefined {
  return card.images ?? card.faces?.[0]?.images;
}
