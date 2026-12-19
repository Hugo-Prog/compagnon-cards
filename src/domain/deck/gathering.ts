/**
 * Constituer un deck avec ses vraies cartes : le joueur coche chaque carte qu'il met de côté.
 * Les cartes sont rangées par « pile de couleur », comme un lot trié à la main : blanc,
 * blanc-bleu, bleu, bleu-noir… puis les autres paires, les cartes de trois couleurs ou plus,
 * les incolores et les terrains.
 */
import { COLORS, type Card, type Color } from '../cards/card';
import type { PoolEntry } from '../collection/pool';

export interface ColorPile {
  /** Couleurs triées dans l'ordre W U B R G (« WU »), ou « multi », « incolore », « terrain ». */
  key: string;
  label: string;
}

const MONO: Record<Color, string> = {
  W: 'Blanc',
  U: 'Bleu',
  B: 'Noir',
  R: 'Rouge',
  G: 'Vert',
};

/** Paires, clé dans l'ordre W U B R G, nom dans l'ordre habituel des joueurs. */
const PAIRS: Record<string, string> = {
  WU: 'Blanc-bleu',
  UB: 'Bleu-noir',
  BR: 'Noir-rouge',
  RG: 'Rouge-vert',
  WG: 'Vert-blanc',
  WB: 'Blanc-noir',
  UR: 'Bleu-rouge',
  BG: 'Noir-vert',
  WR: 'Rouge-blanc',
  UG: 'Vert-bleu',
};

/** Ordre des piles : chaque couleur suivie de sa voisine, puis les paires opposées. */
export const PILE_ORDER = [
  'W',
  'WU',
  'U',
  'UB',
  'B',
  'BR',
  'R',
  'RG',
  'G',
  'WG',
  'WB',
  'UR',
  'BG',
  'WR',
  'UG',
  'multi',
  'incolore',
  'terrain',
] as const;

/** Pile d'une carte : les terrains à part, puis selon ses couleurs. */
export function pileOf(card: Pick<Card, 'colors' | 'typeLine' | 'faces'>): ColorPile {
  const type = card.faces?.[0]?.typeLine ?? card.typeLine;
  if (/\bLand\b/.test(type)) return { key: 'terrain', label: 'Terrains' };
  const colors = COLORS.filter((c) => card.colors.includes(c));
  const [first] = colors;
  if (first === undefined) return { key: 'incolore', label: 'Incolores' };
  if (colors.length === 1) return { key: first, label: MONO[first] };
  const key = colors.join('');
  const pair = PAIRS[key];
  if (pair !== undefined) return { key, label: pair };
  return { key: 'multi', label: 'Trois couleurs ou plus' };
}

/** Rang d'une pile dans l'ordre de rangement. */
export function pileRank(key: string): number {
  const i = (PILE_ORDER as readonly string[]).indexOf(key);
  return i === -1 ? PILE_ORDER.length : i;
}

/** Exemplaires déjà mis de côté pour une carte. */
export function gatheredCount(gathered: readonly PoolEntry[], cardId: string): number {
  return gathered.find((e) => e.cardId === cardId)?.qty ?? 0;
}

/**
 * Coche ou décoche l'exemplaire n° `copy` (à partir de 1) d'une carte. Les cases se comportent
 * comme des étoiles : cocher la 2ᵉ coche aussi la 1ʳᵉ, et la décocher laisse la 1ʳᵉ cochée.
 */
export function toggleCopy(
  gathered: readonly PoolEntry[],
  cardId: string,
  copy: number,
): PoolEntry[] {
  const current = gatheredCount(gathered, cardId);
  const next = copy <= current ? copy - 1 : copy;
  const others = gathered.filter((e) => e.cardId !== cardId);
  return next > 0 ? [...others, { cardId, qty: next }] : others;
}

/** Garde seulement ce qui est encore dans le deck, sans dépasser ses quantités. */
export function clampGathered(
  gathered: readonly PoolEntry[],
  cards: readonly PoolEntry[],
): PoolEntry[] {
  return gathered
    .map(({ cardId, qty }) => ({
      cardId,
      qty: Math.min(qty, cards.find((c) => c.cardId === cardId)?.qty ?? 0),
    }))
    .filter((e) => e.qty > 0);
}

/** Cartes mises de côté sur le total du deck, terrains de base compris. */
export function gatheringProgress(input: {
  cards: readonly PoolEntry[];
  gathered: readonly PoolEntry[];
  basics: Readonly<Record<Color, number>>;
  gatheredBasics: readonly Color[];
}): { done: number; total: number } {
  const spells = input.cards.reduce((sum, e) => sum + e.qty, 0);
  const lands = COLORS.reduce((sum, c) => sum + input.basics[c], 0);
  const doneSpells = clampGathered(input.gathered, input.cards).reduce((s, e) => s + e.qty, 0);
  const doneLands = COLORS.filter((c) => input.gatheredBasics.includes(c)).reduce(
    (sum, c) => sum + input.basics[c],
    0,
  );
  return { done: doneSpells + doneLands, total: spells + lands };
}
