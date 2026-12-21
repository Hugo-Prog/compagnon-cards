import { frontTypeLine, isToken, type Card } from '../cards/card';
import type { SlotPrinting } from './booster-profile';

/*
 * Impression principale ou variante : l'appli le calcule elle-même à partir des cartes
 * chargées, sans qu'une fiche de booster ait à connaître des numéros de collection (et sans
 * aucune donnée Scryfall dans le dépôt).
 *
 * Dans une même extension, les impressions d'une même carte (même texte de règles) forment un
 * groupe. L'impression principale est celle qui a le plus petit numéro de collection : les
 * cartes de base sont numérotées d'abord, les variantes (cadre particulier, sans bordure,
 * illustration étendue…) après. Les autres impressions du groupe sont des variantes.
 */

/**
 * Ce qui fait « la même carte » : son texte de règles (oracleId), à défaut son nom (une carte
 * réversible n'a pas d'oracleId commun). Sert aussi à ne pas sortir deux fois une carte dans
 * un booster, même sous deux impressions.
 */
export function cardKey(card: Pick<Card, 'oracleId' | 'name'>): string {
  return card.oracleId === undefined ? `nom:${card.name}` : `oracle:${card.oracleId}`;
}

/** Vrai pour un terrain de base (face avant), neigeux compris. */
function isBasicLand(card: Pick<Card, 'typeLine' | 'faces'>): boolean {
  const front = frontTypeLine(card);
  return /\bLand\b/.test(front) && /\bBasic\b/.test(front);
}

/** Partie numérique en tête d'un numéro de collection (« 12★ » → 12), ou l'infini. */
function leadingNumber(collectorNumber: string): number {
  const value = Number.parseInt(collectorNumber, 10);
  return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value;
}

/** Comparaison stricte de deux textes, la même sur tous les appareils (pas de locale). */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Ordre des impressions d'une carte : partie numérique en tête du numéro de collection
 * (« 12 » avant « 12a » avant « 120 » ; un numéro sans chiffre en tête vient après), puis le
 * numéro complet, puis l'identifiant, pour un ordre toujours le même.
 */
export function compareCollectorNumbers(
  a: Pick<Card, 'collectorNumber' | 'id'>,
  b: Pick<Card, 'collectorNumber' | 'id'>,
): number {
  const byNumber = leadingNumber(a.collectorNumber) - leadingNumber(b.collectorNumber);
  if (byNumber !== 0 && !Number.isNaN(byNumber)) return byNumber;
  return compareText(a.collectorNumber, b.collectorNumber) || compareText(a.id, b.id);
}

/**
 * Impression de chaque carte chargée, par identifiant : `main` pour l'impression principale de
 * sa carte dans son extension, `variant` pour les autres. Les terrains de base sont toujours
 * principaux (une extension imprime plusieurs illustrations de chaque terrain de base ;
 * `fullArt` les distingue déjà). Les jetons et cartes d'illustration ne comptent pas.
 * Le résultat ne dépend pas de l'ordre des cartes. À calculer une fois par tirage.
 */
export function printingsOf(cards: readonly Card[]): Map<string, SlotPrinting> {
  const printings = new Map<string, SlotPrinting>();
  /** Impression principale retenue pour chaque carte de chaque extension. */
  const mains = new Map<string, Card>();
  for (const card of cards) {
    if (isToken(card)) continue;
    if (isBasicLand(card)) {
      printings.set(card.id, 'main');
      continue;
    }
    const group = `${card.set.toLowerCase()}|${cardKey(card)}`;
    const main = mains.get(group);
    if (main?.id === card.id) continue; // la même carte chargée deux fois
    if (main === undefined) {
      mains.set(group, card);
      printings.set(card.id, 'main');
    } else if (compareCollectorNumbers(card, main) < 0) {
      mains.set(group, card);
      printings.set(main.id, 'variant');
      printings.set(card.id, 'main');
    } else {
      printings.set(card.id, 'variant');
    }
  }
  return printings;
}
