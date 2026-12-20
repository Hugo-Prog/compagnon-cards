import { isToken, type Card } from '../cards/card';
import { seededRandom, type Random } from '../recommendation/random';
import type { BoosterProfile, SlotFilter, SlotOption } from './booster-profile';

/** Carte sortie d'un booster. */
export interface OpenedCard {
  cardId: string;
  foil: boolean;
  /** Libellé de l'emplacement d'où elle sort. */
  slot: string;
}

/** Vrai si la carte est de la sorte demandée par un emplacement. */
export function matchesFilter(card: Pick<Card, 'typeLine'>, filter: SlotFilter): boolean {
  const land = /\bLand\b/.test(card.typeLine);
  const basic = land && /\bBasic\b/.test(card.typeLine);
  switch (filter) {
    case 'basic-land':
      return basic;
    case 'nonbasic-land':
      return land && !basic;
    case 'land':
      return land;
    case 'nonland':
      return !land;
  }
}

/**
 * Cartes qui peuvent sortir pour une possibilité d'emplacement : celles de la bonne extension
 * que Scryfall marque « dans les boosters », de la rareté et de la sorte demandées. Les jetons
 * et cartes d'illustration ne comptent jamais.
 */
export function optionCandidates(
  option: SlotOption,
  profileSet: string,
  cards: readonly Card[],
): Card[] {
  const set = (option.set ?? profileSet).toLowerCase();
  return cards.filter(
    (card) =>
      card.booster &&
      card.set.toLowerCase() === set &&
      !isToken(card) &&
      (option.rarity === undefined || option.rarity.includes(card.rarity)) &&
      (option.filter === undefined || matchesFilter(card, option.filter)),
  );
}

/** Possibilité d'un emplacement à laquelle aucune carte de l'extension ne répond. */
export interface EmptyOption {
  slot: string;
  option: SlotOption;
}

/**
 * Possibilités sans aucune carte (raretés absentes de l'extension, feuille bonus non chargée…).
 * Elles sont ignorées à l'ouverture ; l'appli peut le signaler.
 */
export function emptyOptions(profile: BoosterProfile, cards: readonly Card[]): EmptyOption[] {
  return profile.slots.flatMap((slot) =>
    slot.options
      .filter((option) => optionCandidates(option, profile.set, cards).length === 0)
      .map((option) => ({ slot: slot.label, option })),
  );
}

/** Élément tiré au prorata des poids (tous strictement positifs). */
function weighted<T extends { weight: number }>(items: readonly T[], random: Random): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = random() * total;
  let chosen: T | undefined;
  for (const item of items) {
    chosen = item;
    roll -= item.weight;
    if (roll < 0) break;
  }
  if (chosen === undefined) throw new Error('aucune possibilité à tirer');
  return chosen;
}

/**
 * Ouvre un booster : pour chaque emplacement, une possibilité tirée au prorata des poids
 * (parmi celles qui ont des cartes), puis une carte au hasard parmi ses cartes. Comme dans un
 * vrai booster, une carte non brillante n'y sort pas deux fois, tant qu'il en reste d'autres.
 * Un emplacement sans aucune carte possible est laissé vide.
 */
export function openBooster(
  profile: BoosterProfile,
  cards: readonly Card[],
  random: Random,
): OpenedCard[] {
  const opened: OpenedCard[] = [];
  const drawn = new Set<string>();
  for (const slot of profile.slots) {
    const options = slot.options
      .map((option) => ({
        option,
        weight: option.weight,
        cards: optionCandidates(option, profile.set, cards),
      }))
      .filter((o) => o.weight > 0 && o.cards.length > 0);
    if (options.length === 0) continue;
    for (let i = 0; i < slot.count; i++) {
      const { option, cards: candidates } = weighted(options, random);
      const foil = option.foil === true;
      const fresh = foil ? candidates : candidates.filter((card) => !drawn.has(card.id));
      const pool = fresh.length > 0 ? fresh : candidates;
      const card = pool[Math.floor(random() * pool.length)];
      if (card === undefined) continue;
      if (!foil) drawn.add(card.id);
      opened.push({ cardId: card.id, foil, slot: slot.label });
    }
  }
  return opened;
}

/**
 * Ouvre `count` boosters (6 pour le scellé). La même graine rend toujours les mêmes boosters :
 * une ouverture se rejoue à l'identique.
 */
export function openBoosters(
  profile: BoosterProfile,
  cards: readonly Card[],
  seed: string,
  count: number,
): OpenedCard[][] {
  return Array.from({ length: count }, (_, i) =>
    openBooster(profile, cards, seededRandom(`${seed}/${String(i + 1)}`)),
  );
}

/**
 * Contenu d'un lot à partir de boosters ouverts : quantité de chaque carte, brillante ou non,
 * dans l'ordre de sortie.
 */
export function poolEntries(boosters: readonly OpenedCard[][]): { cardId: string; qty: number }[] {
  const quantities = new Map<string, number>();
  for (const booster of boosters) {
    for (const { cardId } of booster) quantities.set(cardId, (quantities.get(cardId) ?? 0) + 1);
  }
  return [...quantities].map(([cardId, qty]) => ({ cardId, qty }));
}
