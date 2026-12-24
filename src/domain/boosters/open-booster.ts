import { frontTypeLine, isToken, type Card } from '../cards/card';
import { seededRandom, type Random } from '../recommendation/random';
import type {
  BoosterProfile,
  SlotBorder,
  SlotFilter,
  SlotOption,
  SlotPrinting,
} from './booster-profile';
import { cardKey, printingsOf } from './printing';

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
  const front = frontTypeLine(card);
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

/**
 * Vrai si la carte porte l'effet de cadre demandé (« showcase », « inverted »…). Une carte sans
 * effet connu n'en porte aucun.
 */
export function hasFrameEffect(card: Pick<Card, 'frameEffects'>, effect: string): boolean {
  return card.frameEffects?.includes(effect) ?? false;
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
 * Extensions dont Scryfall marque au moins une carte (hors jetons) « dans les boosters », parmi
 * les cartes chargées. Dans ces extensions, la marque fait foi pour toute possibilité que le
 * profil ne borne pas par ses numéros (voir `optionCandidates`). Dans les autres, elle ne dit
 * rien : Scryfall laisse toutes les cartes de certaines extensions à `booster: false`, en
 * anglais comme en français (The Hobbit, Star Trek et Reality Fracture au 22 décembre 2026).
 * Plutôt que d'ouvrir des boosters vides, toutes les cartes (hors jetons) d'une telle extension
 * comptent alors, cartes réservées aux Collector Boosters comprises (comme le repli de
 * `recurringNames`) : c'est aux plages de numéros du profil (`collectorNumbers`) de les écarter.
 */
export function boosterMarkedSets(cards: readonly Card[]): Set<string> {
  const marked = new Set<string>();
  for (const card of cards) {
    if (card.booster && !isToken(card)) marked.add(card.set.toLowerCase());
  }
  return marked;
}

/**
 * Ce qui se calcule une seule fois sur les cartes chargées, pour toutes les possibilités d'un
 * tirage : l'impression (principale ou variante) de chaque carte, et les extensions où la
 * marque « dans les boosters » de Scryfall fait foi.
 */
export interface CardIndex {
  printings: ReadonlyMap<string, SlotPrinting>;
  markedSets: ReadonlySet<string>;
}

/** Prépare l'index des cartes chargées (voir `CardIndex`). */
export function indexCards(cards: readonly Card[]): CardIndex {
  return { printings: printingsOf(cards), markedSets: boosterMarkedSets(cards) };
}

/**
 * Cartes qui peuvent sortir pour une possibilité d'emplacement : celles de la bonne extension
 * que Scryfall marque « dans les boosters », de la rareté, de la sorte, de l'impression
 * (principale ou variante), de la bordure, de l'effet de cadre, de l'illustration (intégrale ou
 * non) et des numéros demandés. Les jetons et cartes d'illustration ne comptent jamais. Si aucune carte de
 * l'extension n'est marquée « dans les boosters », toutes ses cartes comptent (voir
 * `boosterMarkedSets`).
 *
 * Le profil fait autorité sur ses plages de numéros : une possibilité bornée par
 * `collectorNumbers` prend les cartes de sa plage que Scryfall les marque ou non. La marque
 * peut manquer sur des impressions que la source met dans les Play Boosters (les variantes sans
 * bordure de Spider-Man, numéros 199 à 231, quand les numéros 1 à 198 la portent), et une plage
 * est une donnée sourcée, relevée à la main, plus précise qu'elle. La plage ne remplace que la
 * marque : toutes les autres conditions restent, et une possibilité sans plage suit la marque
 * comme avant. Rien ne change donc dans une extension sans aucune carte marquée.
 *
 * Les cartes sont rangées dans un ordre fixe : la même graine tire les mêmes cartes, que
 * l'extension vienne du réseau ou du cache.
 * `index` (calculé par `indexCards` sur les mêmes cartes) évite de refaire ses calculs pour
 * chaque possibilité ; il est calculé ici s'il manque.
 */
export function optionCandidates(
  option: SlotOption,
  profileSet: string,
  cards: readonly Card[],
  index: CardIndex = indexCards(cards),
): Card[] {
  const set = (option.set ?? profileSet).toLowerCase();
  const range = option.collectorNumbers;
  // La marque « dans les boosters » ne trie que si l'extension a au moins une carte marquée, et
  // seulement pour une possibilité sans plage de numéros : une plage fait autorité sur elle.
  const byMark = range === undefined && index.markedSets.has(set);
  return cards
    .filter((card) => {
      if (card.set.toLowerCase() !== set || isToken(card)) return false;
      if (byMark && !card.booster) return false;
      if (option.rarity !== undefined && !option.rarity.includes(card.rarity)) return false;
      if (option.filter !== undefined && !matchesFilter(card, option.filter)) return false;
      if (option.printing !== undefined && index.printings.get(card.id) !== option.printing) {
        return false;
      }
      if (option.border !== undefined && !matchesBorder(card, option.border)) return false;
      if (option.frameEffect !== undefined && !hasFrameEffect(card, option.frameEffect)) {
        return false;
      }
      if (option.fullArt !== undefined && (card.fullArt === true) !== option.fullArt) return false;
      if (range === undefined) return true;
      const value = collectorValue(card.collectorNumber);
      return value >= range.from && value <= range.to;
    })
    .sort(byId);
}

/**
 * Ce qui fait « la même carte » dans un booster : son texte de règles (à défaut son nom), pas
 * son impression. C'est aussi ce qui regroupe une impression principale et ses variantes.
 */
const sameCard = cardKey;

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
  const index = indexCards(cards);
  return profile.slots.flatMap((slot) =>
    slot.options
      .filter((option) => optionCandidates(option, profile.set, cards, index).length === 0)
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

/** Un emplacement prêt à tirer : ses possibilités qui ont des cartes, avec leurs cartes. */
interface PreparedSlot {
  label: string;
  count: number;
  options: { option: SlotOption; weight: number; cards: Card[] }[];
}

/**
 * Prépare un tirage : les cartes de chaque possibilité, calculées une seule fois (impressions
 * principales et variantes, extensions sans marque « dans les boosters » comprises) pour tous
 * les boosters ouverts d'un coup.
 */
function prepareSlots(profile: BoosterProfile, cards: readonly Card[]): PreparedSlot[] {
  const index = indexCards(cards);
  return profile.slots.map((slot) => ({
    label: slot.label,
    count: slot.count,
    options: slot.options
      .map((option) => ({
        option,
        weight: option.weight,
        cards: optionCandidates(option, profile.set, cards, index),
      }))
      .filter((o) => o.weight > 0 && o.cards.length > 0),
  }));
}

/**
 * Ouvre un booster : pour chaque emplacement, une possibilité tirée au prorata des poids
 * (parmi celles qui ont des cartes), puis une carte au hasard parmi ses cartes. Comme dans un
 * vrai booster, une carte non brillante n'y sort pas deux fois (même sous une autre
 * impression, principale ou variante) : si la possibilité tirée n'a plus de carte neuve, une
 * autre possibilité de l'emplacement est tirée à sa place, tant qu'il en reste.
 * Un emplacement sans aucune carte possible est laissé vide.
 */
export function openBooster(
  profile: BoosterProfile,
  cards: readonly Card[],
  random: Random,
): OpenedCard[] {
  return drawBooster(prepareSlots(profile, cards), random);
}

/**
 * Tire un booster dans des emplacements préparés.
 * Si la possibilité tirée n'a plus de carte neuve (un petit groupe, comme une seule commune à
 * cadre Klingon, dont la carte ou sa version de base est déjà sortie), on tire de nouveau,
 * toujours au prorata des poids, parmi les possibilités de l'emplacement qui en ont encore :
 * la carte ne sort pas deux fois. Ce second tirage n'a lieu que dans ce cas, si bien qu'une
 * ouverture sans groupe épuisé reste la même qu'avant.
 */
function drawBooster(slots: readonly PreparedSlot[], random: Random): OpenedCard[] {
  const opened: OpenedCard[] = [];
  const drawn = new Set<string>();
  /** Vrai si la possibilité peut encore donner une carte qui n'est pas déjà sortie. */
  const hasFresh = (o: PreparedSlot['options'][number]): boolean =>
    o.option.foil === true || o.cards.some((card) => !drawn.has(sameCard(card)));
  for (const slot of slots) {
    const { options } = slot;
    if (options.length === 0) continue;
    for (let i = 0; i < slot.count; i++) {
      let chosen = weighted(options, random);
      if (!hasFresh(chosen)) {
        const remaining = options.filter(hasFresh);
        if (remaining.length > 0) chosen = weighted(remaining, random);
      }
      const { option, cards: candidates } = chosen;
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
  const slots = prepareSlots(profile, cards);
  return Array.from({ length: count }, (_, i) =>
    drawBooster(slots, seededRandom(`${seed}/${String(i + 1)}`)),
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
