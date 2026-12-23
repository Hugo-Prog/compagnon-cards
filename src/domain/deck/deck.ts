/**
 * Un deck gardé : son nom, son extension, les lots d'où viennent ses cartes, et ses cartes
 * (sorts et terrains spéciaux) par identifiant seulement. Les terrains de base ne sont pas
 * rangés : ils se recalculent à partir des symboles de mana (voir mana-base.ts).
 */
import { COLORS, displayName, type Card, type Color } from '../cards/card';
import { withCurrentIds, type PoolEntry } from '../collection/pool';
import { clampGathered } from './gathering';
import type { ColorCounts } from './mana-base';

export const DECK_SCHEMA_VERSION = 2;

export interface Deck {
  schemaVersion: number;
  id: string;
  name: string;
  /** Code de l'extension, en minuscules. */
  set: string;
  /** Lots dont viennent les cartes (la réserve). */
  poolIds: string[];
  createdAt: Date;
  updatedAt: Date;
  cards: PoolEntry[];
  /** Exemplaires déjà mis de côté en constituant le deck avec ses vraies cartes (schéma 2). */
  gathered: PoolEntry[];
  /** Terrains de base déjà mis de côté, par couleur (schéma 2). */
  gatheredBasics: Color[];
}

/**
 * Le deck sous les identifiants d'aujourd'hui de ses cartes (voir `replacedCardIds`), cartes
 * déjà mises de côté comprises. Rend le deck reçu lui-même quand rien ne change.
 */
export function withCurrentDeckIds(deck: Deck, replaced: ReadonlyMap<string, string>): Deck {
  const cards = withCurrentIds(deck.cards, replaced);
  const gathered = withCurrentIds(deck.gathered, replaced);
  if (cards === deck.cards && gathered === deck.gathered) return deck;
  return { ...deck, cards, gathered: clampGathered(gathered, cards) };
}

/** Quantité par carte, exemplaires d'une même carte regroupés. */
function countByCard(entries: readonly PoolEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { cardId, qty } of entries) {
    if (qty > 0) counts.set(cardId, (counts.get(cardId) ?? 0) + qty);
  }
  return counts;
}

/** Vrai si les deux listes ont les mêmes cartes, exemplaires compris, dans n'importe quel ordre. */
export function sameCards(a: readonly PoolEntry[], b: readonly PoolEntry[]): boolean {
  const left = countByCard(a);
  const right = countByCard(b);
  return left.size === right.size && [...left].every(([id, qty]) => right.get(id) === qty);
}

/** Le deck gardé de cette extension qui a exactement ces cartes, s'il y en a un. */
export function findSameDeck(
  decks: readonly Deck[],
  set: string,
  cards: readonly PoolEntry[],
): Deck | undefined {
  return decks.find((d) => d.set === set && sameCards(d.cards, cards));
}

/** Noms des terrains de base, au singulier et au pluriel. */
export const BASIC_LAND_NAMES: Record<Color, { one: string; many: string }> = {
  W: { one: 'Plaine', many: 'Plaines' },
  U: { one: 'Île', many: 'Îles' },
  B: { one: 'Marais', many: 'Marais' },
  R: { one: 'Montagne', many: 'Montagnes' },
  G: { one: 'Forêt', many: 'Forêts' },
};

/** « 9 Montagnes », « 1 Plaine ». */
export function basicLandLabel(color: Color, count: number): string {
  const names = BASIC_LAND_NAMES[color];
  return `${String(count)} ${count > 1 ? names.many : names.one}`;
}

/** Liste texte du deck, une ligne « quantité nom » par carte, terrains de base à la fin. */
export function deckToText(
  cards: readonly { card: Card; qty: number }[],
  basics: ColorCounts,
): string {
  const lines = cards.map(({ card, qty }) => `${String(qty)} ${displayName(card)}`);
  for (const c of COLORS) {
    if (basics[c] > 0) lines.push(`${String(basics[c])} ${BASIC_LAND_NAMES[c].one}`);
  }
  return lines.join('\n');
}

/** Couleurs et courbe de mana d'un deck gardé, pour le résumer en une ligne. */
export interface DeckSummary {
  /** Couleurs de ses sorts, dans l'ordre WUBRG. */
  colors: Color[];
  /** Sorts par coût : indices 0 à 6, le dernier regroupe 6 et plus. */
  curve: number[];
  /** Exemplaires de sorts et de terrains spéciaux. */
  total: number;
}

/** Résume un deck à partir de ses cartes connues (les inconnues comptent dans le total seul). */
export function deckSummary(entries: readonly PoolEntry[], cards: readonly Card[]): DeckSummary {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const curve = [0, 0, 0, 0, 0, 0, 0];
  const seen = new Set<Color>();
  let total = 0;
  for (const { cardId, qty } of entries) {
    total += qty;
    const card = byId.get(cardId);
    if (!card || /\bLand\b/.test(card.typeLine)) continue;
    const i = Math.min(6, Math.max(0, Math.round(card.cmc)));
    curve[i] = (curve[i] ?? 0) + qty;
    for (const c of card.colors) seen.add(c);
  }
  return { colors: COLORS.filter((c) => seen.has(c)), curve, total };
}
