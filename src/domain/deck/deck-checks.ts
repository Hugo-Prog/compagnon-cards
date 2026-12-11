/**
 * Repères de validité d'un deck de limité (US-10) : des conseils, jamais bloquants, sauf le
 * minimum de 40 cartes qui est une règle du format.
 */

export interface DeckCheck {
  level: 'error' | 'warning' | 'ok';
  message: string;
}

export interface DeckShape {
  /** Cartes du deck, terrains compris. */
  total: number;
  /** Couleurs principales (une couleur légère ne compte pas). */
  mainColors: number;
  creatures: number;
  /** Sorts par coût, de 0 à 6 et plus. */
  curve: readonly number[];
  averageCmc: number;
}

export const CHECK_RULES = {
  minCards: 40,
  maxMainColors: 2,
  minCreatures: 14,
  maxCreatures: 18,
  maxFivePlus: 5,
  maxAverageCmc: 3.3,
} as const;

const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export function checkDeck(deck: DeckShape): DeckCheck[] {
  const r = CHECK_RULES;
  const checks: DeckCheck[] = [];
  if (deck.total < r.minCards) {
    checks.push({
      level: 'error',
      message: `Le deck a ${String(deck.total)} cartes : il en faut au moins ${String(r.minCards)}.`,
    });
  }
  if (deck.mainColors > r.maxMainColors) {
    checks.push({
      level: 'warning',
      message: `${String(deck.mainColors)} couleurs principales : en limité, deux couleurs sont plus fiables.`,
    });
  }
  const fivePlus = (deck.curve[5] ?? 0) + (deck.curve[6] ?? 0);
  if (fivePlus > r.maxFivePlus || deck.averageCmc > r.maxAverageCmc) {
    checks.push({
      level: 'warning',
      message: `Courbe haute : ${String(fivePlus)} cartes à 5 manas ou plus, coût moyen ${decimal.format(deck.averageCmc)}.`,
    });
  }
  if (deck.creatures < r.minCreatures || deck.creatures > r.maxCreatures) {
    checks.push({
      level: 'warning',
      message: `${String(deck.creatures)} créatures : le repère est de 15 à 17.`,
    });
  }
  if (checks.length === 0) {
    checks.push({ level: 'ok', message: 'Le deck respecte les repères de construction.' });
  }
  return checks;
}
