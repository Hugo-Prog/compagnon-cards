import { normalizeText } from '../sets/select-sets';
import { printedNameOf, type Card, type Color, type Rarity } from './card';

/** Filtre de couleur : une des cinq couleurs, « incolore » ou « multicolore ». */
export type ColorFilter = Color | 'colorless' | 'multicolor';

/** Grands types de cartes, tels qu'ils apparaissent dans la ligne de type anglaise. */
export const CARD_TYPES = [
  'Creature',
  'Instant',
  'Sorcery',
  'Enchantment',
  'Artifact',
  'Planeswalker',
  'Battle',
  'Land',
] as const;

export type CardType = (typeof CARD_TYPES)[number];

/** Valeur de mana à partir de laquelle les cartes sont regroupées (« 7 ou plus »). */
export const MAX_MANA_VALUE_FILTER = 7;

export interface CardFilters {
  /** Au moins une de ces couleurs (vide : toutes). */
  colors: ColorFilter[];
  rarities: Rarity[];
  types: CardType[];
  /** Valeurs de mana retenues ; 7 signifie « 7 ou plus ». */
  manaValues: number[];
  /** Texte recherché dans le nom français ou anglais. */
  query: string;
}

export const NO_FILTERS: CardFilters = {
  colors: [],
  rarities: [],
  types: [],
  manaValues: [],
  query: '',
};

function matchesColor(card: Card, filter: ColorFilter): boolean {
  switch (filter) {
    case 'colorless':
      return card.colors.length === 0;
    case 'multicolor':
      return card.colors.length > 1;
    default:
      return card.colors.includes(filter);
  }
}

function matchesQuery(card: Card, query: string): boolean {
  const wanted = normalizeText(query);
  if (wanted === '') return true;
  // Le nom imprimé entier (celui des faces réunies, pour une carte à plusieurs faces) : le
  // titre que la galerie affiche se retrouve en le tapant tel quel.
  const names = [
    card.name,
    printedNameOf(card),
    card.flavorName,
    ...(card.faces ?? []).map((f) => f.printedName),
  ];
  return names.some((name) => name !== undefined && normalizeText(name).includes(wanted));
}

/** Vrai si la carte passe tous les filtres (chaque groupe vide laisse tout passer). */
export function matchesFilters(card: Card, filters: CardFilters): boolean {
  const manaValue = Math.min(Math.floor(card.cmc), MAX_MANA_VALUE_FILTER);
  return (
    (filters.colors.length === 0 || filters.colors.some((c) => matchesColor(card, c))) &&
    (filters.rarities.length === 0 || filters.rarities.includes(card.rarity)) &&
    (filters.types.length === 0 || filters.types.some((t) => card.typeLine.includes(t))) &&
    (filters.manaValues.length === 0 || filters.manaValues.includes(manaValue)) &&
    matchesQuery(card, filters.query)
  );
}

/**
 * Compare deux numéros de collection dans l'ordre naturel :
 * « 9 » avant « 10 », « 10 » avant « 10a », puis ordre alphabétique.
 */
export function compareCollectorNumbers(a: string, b: string): number {
  const na = Number.parseInt(a, 10);
  const nb = Number.parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  if (Number.isNaN(na) !== Number.isNaN(nb)) return Number.isNaN(na) ? 1 : -1;
  return a.localeCompare(b, 'en');
}

/**
 * Filtre puis trie par numéro de collection. Ne modifie pas la liste reçue. Sans extension
 * principale, les extensions se suivent dans l'ordre de leurs codes : celui dans lequel
 * Scryfall envoie les cartes d'une recherche sur plusieurs extensions.
 */
export function selectCards(
  cards: readonly Card[],
  filters: CardFilters,
  mainSet?: string,
): Card[] {
  // Les cartes de l'extension principale d'abord, puis celles des extensions bonus, chacune
  // dans l'ordre de ses numéros : BBB 1, BBB 2… puis BBX 1, BBX 2…
  const setRank = (card: Card) => (card.set === mainSet ? '' : card.set);
  return cards
    .filter((card) => matchesFilters(card, filters))
    .sort(
      (a, b) =>
        setRank(a).localeCompare(setRank(b)) ||
        compareCollectorNumbers(a.collectorNumber, b.collectorNumber),
    );
}
