/**
 * Lots de cartes : les cartes ouvertes lors d'une même occasion (avant-première, boosters
 * achetés…), en vrai ou, plus tard, simulées. Un lot ne garde que des identifiants de cartes
 * et des quantités : jamais de copie des données Scryfall, jamais de prix.
 */
import { displayName, isToken, printedNameOf, type Card } from '../cards/card';
import { compareCollectorNumbers } from '../cards/card-filters';
import { normalizeText } from '../sets/select-sets';

/**
 * Version du schéma d'un lot. 2 (14 décembre 2026) : extensions complémentaires
 * (`extraSets`) ; un lot de la version 1 en a zéro. 3 (21 décembre 2026) : graine de
 * l'ouverture d'un lot simulé (`seed`, facultative) ; un lot de la version 2 n'en a pas.
 */
export const POOL_SCHEMA_VERSION = 3;

/** D'où viennent les cartes : ouvertes en vrai, ou simulées dans l'appli. */
export type PoolOrigin = 'real' | 'virtual';

export interface PoolEntry {
  /** Identifiant Scryfall de l'impression. */
  cardId: string;
  qty: number;
}

export interface Pool {
  schemaVersion: typeof POOL_SCHEMA_VERSION;
  id: string;
  name: string;
  /** Code de l'extension principale, en minuscules. */
  set: string;
  /**
   * Extensions complémentaires choisies par le joueur, en minuscules : feuilles bonus
   * partagées entre plusieurs extensions (« Marvel Universe », « Special Guests »…).
   * Leurs cartes peuvent entrer dans le lot comme celles de l'extension principale.
   */
  extraSets: string[];
  origin: PoolOrigin;
  /**
   * Graine de l'ouverture d'un lot simulé (scellé) : la même graine rouvre les mêmes boosters,
   * pour rejouer l'ouverture. Absente des lots réels et des lots d'avant le schéma 3.
   */
  seed?: string | undefined;
  createdAt: Date;
  updatedAt: Date;
  cards: PoolEntry[];
}

/**
 * Les lots de cartes possédées en vrai. Un lot simulé (scellé) reste visible dans « Mes
 * cartes », mais ses cartes ne sont pas possédées : elles ne comptent ni dans le total d'une
 * extension, ni dans les decks proposés à partir des cartes possédées.
 */
export function ownedPools<P extends Pick<Pool, 'origin'>>(pools: readonly P[]): P[] {
  return pools.filter((p) => p.origin === 'real');
}

/** Une carte du lot, avec ses données et sa quantité. */
export interface PoolCard {
  card: Card;
  qty: number;
}

/** Ajoute une extension complémentaire (sans doublon, ni l'extension principale). */
export function withExtraSet(pool: Pick<Pool, 'set' | 'extraSets'>, setCode: string): string[] {
  const code = setCode.trim().toLowerCase();
  if (code === '' || code === pool.set || pool.extraSets.includes(code)) return pool.extraSets;
  return [...pool.extraSets, code];
}

/** Retire une extension complémentaire. */
export function withoutExtraSet(pool: Pick<Pool, 'extraSets'>, setCode: string): string[] {
  return pool.extraSets.filter((code) => code !== setCode.toLowerCase());
}

/** Toutes les extensions complémentaires de plusieurs lots, sans doublon, triées. */
export function extraSetsOf(pools: readonly Pick<Pool, 'extraSets'>[]): string[] {
  return [...new Set(pools.flatMap((p) => p.extraSets))].sort();
}

/** Nombre de cartes du lot, exemplaires compris. */
/**
 * Nom libre pour un lot : le même s'il n'est pas pris, sinon « Nom (2) », « Nom (3) »…
 * Sert à l'import, pour qu'un fichier importé deux fois ne donne pas deux lots indiscernables.
 */
export function uniquePoolName(name: string, taken: readonly string[]): string {
  const names = new Set(taken);
  if (!names.has(name)) return name;
  let n = 2;
  while (names.has(`${name} (${String(n)})`)) n += 1;
  return `${name} (${String(n)})`;
}

/** Les lots d'une extension, regroupés pour l'onglet « Mes cartes ». */
export interface SetCollection {
  set: string;
  /** Lots de l'extension, le plus récent d'abord. */
  pools: Pool[];
  /** Cartes possédées de ses lots, exemplaires compris (sans les lots simulés). */
  total: number;
  /** Dernière modification d'un de ses lots. */
  updatedAt: Date;
}

/**
 * Toute la collection, rangée par extension : l'extension touchée en dernier d'abord, et dans
 * chacune, le lot le plus récent d'abord.
 */
export function groupPoolsBySet(pools: readonly Pool[]): SetCollection[] {
  const bySet = new Map<string, Pool[]>();
  for (const pool of pools) bySet.set(pool.set, [...(bySet.get(pool.set) ?? []), pool]);
  return [...bySet.entries()]
    .map(([set, list]) => ({
      set,
      pools: [...list].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      total: ownedPools(list).reduce((sum, p) => sum + poolSize(p.cards), 0),
      updatedAt: new Date(Math.max(...list.map((p) => p.updatedAt.getTime()))),
    }))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

/**
 * Vrai si les deux listes donnent exactement les mêmes cartes, en même quantité, quel que soit
 * leur ordre (une carte peut y apparaître sur plusieurs lignes).
 */
export function sameContents(a: readonly PoolEntry[], b: readonly PoolEntry[]): boolean {
  const counts = new Map<string, number>();
  for (const { cardId, qty } of a) counts.set(cardId, (counts.get(cardId) ?? 0) + qty);
  for (const { cardId, qty } of b) counts.set(cardId, (counts.get(cardId) ?? 0) - qty);
  return [...counts.values()].every((n) => n === 0);
}

export function poolSize(entries: readonly PoolEntry[]): number {
  return entries.reduce((sum, e) => sum + e.qty, 0);
}

/** Quantité d'une carte dans le lot (0 si absente). */
export function quantityOf(entries: readonly PoolEntry[], cardId: string): number {
  return entries.find((e) => e.cardId === cardId)?.qty ?? 0;
}

/**
 * Fixe la quantité d'une carte. À 0 ou moins, la carte quitte le lot ;
 * une carte nouvelle s'ajoute à la fin, pour garder l'ordre de saisie.
 */
export function withQuantity(
  entries: readonly PoolEntry[],
  cardId: string,
  qty: number,
): PoolEntry[] {
  const wanted = Math.max(0, Math.floor(qty));
  if (!entries.some((e) => e.cardId === cardId)) {
    return wanted > 0 ? [...entries, { cardId, qty: wanted }] : [...entries];
  }
  return entries.flatMap((e) =>
    e.cardId !== cardId ? [e] : wanted > 0 ? [{ cardId, qty: wanted }] : [],
  );
}

/** Ajoute `count` exemplaires d'une carte (1 par défaut). */
export function withAdded(entries: readonly PoolEntry[], cardId: string, count = 1): PoolEntry[] {
  return withQuantity(entries, cardId, quantityOf(entries, cardId) + count);
}

/**
 * Les identifiants remplacés : pour chaque carte montrée en français à la place de sa jumelle
 * anglaise, « identifiant de l'anglaise → identifiant de la carte ». Les lots et les decks ne
 * gardent que des identifiants : ceux qui tiennent encore celui de l'anglaise désignent
 * aujourd'hui cette carte-là.
 */
export function replacedCardIds(cards: readonly Card[]): Map<string, string> {
  const replaced = new Map<string, string>();
  for (const card of cards) {
    if (card.englishId !== undefined && card.englishId !== card.id) {
      replaced.set(card.englishId, card.id);
    }
  }
  return replaced;
}

/**
 * Les mêmes cartes sous leurs identifiants d'aujourd'hui (voir `replacedCardIds`) : une entrée
 * qui tient un identifiant remplacé prend le nouveau, et s'ajoute à celle qui le tenait déjà.
 * L'ordre de saisie est gardé. Rend la liste reçue elle-même quand rien ne change, pour que
 * l'appelant le sache sans comparer.
 */
export function withCurrentIds(
  entries: PoolEntry[],
  replaced: ReadonlyMap<string, string>,
): PoolEntry[] {
  if (!entries.some((e) => replaced.has(e.cardId))) return entries;
  return entries.reduce<PoolEntry[]>(
    (all, e) => withAdded(all, replaced.get(e.cardId) ?? e.cardId, e.qty),
    [],
  );
}

/** Réunit plusieurs lots : « mes cartes » d'une extension. */
export function mergeEntries(lots: readonly (readonly PoolEntry[])[]): PoolEntry[] {
  return lots.reduce<PoolEntry[]>(
    (all, entries) => entries.reduce((acc, e) => withAdded(acc, e.cardId, e.qty), all),
    [],
  );
}

/**
 * Lit ce que le joueur a tapé comme numéro de collection : espaces et zéros de tête
 * ignorés, et « 123/286 » (tel qu'imprimé sur certaines cartes) compris comme « 123 ».
 */
export function normalizeCollectorNumber(input: string): string {
  const beforeSlash = input.split('/')[0] ?? '';
  const compact = beforeSlash.replace(/\s+/g, '').toLowerCase();
  return compact.replace(/^0+(?=.)/, '');
}

/** « MAR 12 », « mar-12 » ou « mar:12 » : un code d'extension, puis le numéro. */
const SET_PREFIX = /^([a-z][a-z0-9]{1,5})\s*[\s:-]\s*(\S.*)$/i;

/** Sépare « MAR 12 » en extension (« mar ») et numéro (« 12 ») ; sans code, pas d'extension. */
export function parseCollectorInput(input: string): { set?: string; number: string } {
  const prefixed = SET_PREFIX.exec(input.trim());
  const set = prefixed?.[1]?.toLowerCase();
  const number = normalizeCollectorNumber(prefixed?.[2] ?? input);
  return set === undefined ? { number } : { set, number };
}

/** Signes typographiques en fin de numéro (« 177† », « 12★ ») : tout sauf lettres et chiffres. */
const TRAILING_SIGNS = /[^0-9a-z]+$/;

/**
 * La carte qui porte ce numéro de collection, si elle existe. Une carte d'une extension
 * bonus se saisit avec le code de son extension devant (« MAR 12 ») ; sans code, la
 * carte de l'extension principale passe avant celle d'une extension bonus.
 *
 * Un numéro imprimé avec un signe final (« 177† ») se trouve aussi sans lui : « 177 » est ce
 * que le joueur tape, faute de pouvoir taper le signe. La carte qui porte exactement le numéro
 * passe d'abord ; dans l'extension principale, celle au signe final passe avant la carte de
 * même numéro d'une extension bonus. Jamais une lettre retirée : « 551 » ne trouve pas « 551a ».
 */
export function findByCollectorNumber(
  cards: readonly Card[],
  input: string,
  mainSet?: string,
): Card | undefined {
  const { set, number: wanted } = parseCollectorInput(input);
  if (wanted === '') return undefined;
  const candidates = cards.filter((c) => set === undefined || c.set.toLowerCase() === set);
  const exact = (c: Card) => normalizeCollectorNumber(c.collectorNumber) === wanted;
  const unsigned = (c: Card) =>
    normalizeCollectorNumber(c.collectorNumber).replace(TRAILING_SIGNS, '') === wanted;
  const main = candidates.filter((c) => c.set === mainSet?.toLowerCase());
  return (
    main.find(exact) ?? main.find(unsigned) ?? candidates.find(exact) ?? candidates.find(unsigned)
  );
}

/** Cartes dont le nom (français ou anglais) contient la recherche, au plus `limit`. */
export function searchByName(cards: readonly Card[], query: string, limit = 8): Card[] {
  const wanted = normalizeText(query);
  if (wanted === '') return [];
  return cards
    .filter((c) =>
      [
        c.name,
        printedNameOf(c),
        c.flavorName,
        ...(c.faces ?? []).flatMap((f) => [f.name, f.printedName]),
      ].some((n) => n !== undefined && normalizeText(n).includes(wanted)),
    )
    .slice(0, limit);
}

const COLOR_ORDER = ['W', 'U', 'B', 'R', 'G'] as const;

/** Rang d'une carte dans le tri par couleur : blanc, bleu, noir, rouge, vert, multicolore, incolore. */
function colorRank(card: Card): number {
  if (card.colors.length > 1) return COLOR_ORDER.length;
  const [only] = card.colors;
  return only === undefined ? COLOR_ORDER.length + 1 : COLOR_ORDER.indexOf(only);
}

/**
 * Associe chaque entrée du lot à sa carte, triées par couleur, puis coût, puis numéro.
 * Une carte introuvable (données pas encore chargées) est ignorée.
 */
export function resolvePool(entries: readonly PoolEntry[], cards: readonly Card[]): PoolCard[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return entries
    .flatMap((e) => {
      const card = byId.get(e.cardId);
      return card ? [{ card, qty: e.qty }] : [];
    })
    .sort(
      (a, b) =>
        colorRank(a.card) - colorRank(b.card) ||
        a.card.cmc - b.card.cmc ||
        compareCollectorNumbers(a.card.collectorNumber, b.card.collectorNumber),
    );
}

/** Groupe du tri par couleur, pour les intertitres de la liste. */
/** Groupe d'une carte dans un lot : sa couleur, ou « jetons » pour les cartes annexes. */
export type PoolColorGroup = (typeof COLOR_ORDER)[number] | 'multicolor' | 'colorless' | 'token';

export function colorGroupOf(card: Card): PoolColorGroup {
  if (isToken(card)) return 'token';
  if (card.colors.length > 1) return 'multicolor';
  return card.colors[0] ?? 'colorless';
}

/** Nombre de cartes par groupe de couleur, exemplaires compris. */
export function countByColorGroup(
  pool: readonly PoolCard[],
): Partial<Record<PoolColorGroup, number>> {
  const counts: Partial<Record<PoolColorGroup, number>> = {};
  for (const { card, qty } of pool) {
    const group = colorGroupOf(card);
    counts[group] = (counts[group] ?? 0) + qty;
  }
  return counts;
}

/** Liste texte « quantité nom », une ligne par carte, dans l'ordre du lot. */
export function toTextList(pool: readonly PoolCard[]): string {
  return pool.map(({ card, qty }) => `${String(qty)} ${displayName(card)}`).join('\n');
}
