import { isToken, type Card } from '../cards/card';
import { seededRandom, type Random } from '../recommendation/random';
import type { BoosterProfile, SlotBorder, SlotFilter, SlotOption } from './booster-profile';

/** Carte sortie d'un booster. */
export interface OpenedCard {
  cardId: string;
  foil: boolean;
  /** Libellé de l'emplacement d'où elle sort. */
  slot: string;
}

/**
 * Vrai si la carte est de la sorte demandée par un emplacement. Seule compte la face avant :
 * une carte « sort // terrain » se range avec les sorts.
 */
export function matchesFilter(card: Pick<Card, 'typeLine' | 'faces'>, filter: SlotFilter): boolean {
  const front = card.faces?.[0]?.typeLine ?? card.typeLine.split(' // ')[0] ?? '';
  const land = /\bLand\b/.test(front);
  const basic = land && /\bBasic\b/.test(front);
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
 * Vrai si la bordure de la carte est celle demandée : « sans bordure » seulement pour
 * `borderless` ; toute autre bordure, ou une bordure inconnue (carte gardée avant la v0.4),
 * compte comme `bordered`.
 */
export function matchesBorder(card: Pick<Card, 'borderColor'>, border: SlotBorder): boolean {
  return (card.borderColor === 'borderless') === (border === 'borderless');
}

/** Partie numérique d'un numéro de collection (« 12★ » → 12), ou NaN. */
function collectorValue(collectorNumber: string): number {
  return Number.parseInt(collectorNumber, 10);
}

/** Ordre fixe des cartes, quelle que soit leur provenance (réseau ou cache de l'appareil). */
function byId(a: Card, b: Card): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Cartes qui peuvent sortir pour une possibilité d'emplacement : celles de la bonne extension
 * que Scryfall marque « dans les boosters », de la rareté, de la sorte, de la bordure, de
 * l'illustration (intégrale ou non) et des numéros demandés.
 * Les jetons et cartes d'illustration ne comptent jamais. Elles sont rangées dans un ordre
 * fixe : la même graine tire les mêmes cartes, que l'extension vienne du réseau ou du cache.
 */
export function optionCandidates(
  option: SlotOption,
  profileSet: string,
  cards: readonly Card[],
): Card[] {
  const set = (option.set ?? profileSet).toLowerCase();
  const range = option.collectorNumbers;
  return cards
    .filter((card) => {
      if (!card.booster || card.set.toLowerCase() !== set || isToken(card)) return false;
      if (option.rarity !== undefined && !option.rarity.includes(card.rarity)) return false;
      if (option.filter !== undefined && !matchesFilter(card, option.filter)) return false;
      if (option.border !== undefined && !matchesBorder(card, option.border)) return false;
      if (option.fullArt !== undefined && (card.fullArt === true) !== option.fullArt) return false;
      if (range === undefined) return true;
      const value = collectorValue(card.collectorNumber);
      return value >= range.from && value <= range.to;
    })
    .sort(byId);
}

/** Ce qui fait « la même carte » dans un booster : son texte de règles, pas son impression. */
const sameCard = (card: Card) => card.oracleId ?? card.id;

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
 * vrai booster, une carte non brillante n'y sort pas deux fois (même sous une autre
 * impression), tant qu'il en reste d'autres.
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
      const fresh = foil ? candidates : candidates.filter((card) => !drawn.has(sameCard(card)));
      const pool = fresh.length > 0 ? fresh : candidates;
      const card = pool[Math.floor(random() * pool.length)];
      if (card === undefined) continue;
      if (!foil) drawn.add(sameCard(card));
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
