import { artistOf, frontImages, isToken, type Card } from '../cards/card';
import {
  backdropCandidates,
  backdropKey,
  backdropPool,
  illustrationKey,
  isEmblematic,
  pickBySeed,
} from '../game/card-backdrop';
import { seededRandom, shuffled } from '../recommendation/random';
import { keywordMatcher } from './set-keywords';

/*
 * Le bandeau en tête d'une extension : quelles illustrations y mettre. Fonctions pures ; le
 * hasard est piloté par une graine (entre 0 et 1), pour qu'un bandeau ne change pas à chaque
 * affichage, seulement quand on redemande le hasard.
 */

/** D'où viennent les illustrations du bandeau. */
export type BannerSource = 'favorites' | 'chosen' | 'lands' | 'emblematic' | 'all' | 'image';

export const BANNER_SOURCES: readonly BannerSource[] = [
  'favorites',
  'chosen',
  'lands',
  'emblematic',
  'all',
  'image',
];

/** Une seule illustration, tirée au hasard, ou toutes celles de la source, qui défilent. */
export type DisplayMode = 'one' | 'scroll';

/** Une seule impression par œuvre, dans l'ordre reçu. */
function uniqueArtworks(cards: readonly Card[]): Card[] {
  const seen = new Set<string>();
  return cards.filter((c) => {
    const key = illustrationKey(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const NUMBERS = new Intl.Collator('fr', { numeric: true });
const byNumber = (a: Card, b: Card) => NUMBERS.compare(a.collectorNumber, b.collectorNumber);

/**
 * Les terrains de l'extension elle-même (de base compris), avec une image, une fois par œuvre,
 * par numéro. Ce sont souvent les illustrations qui montrent le mieux le monde de l'extension.
 */
export function landCards(cards: readonly Card[], setCode: string): Card[] {
  return uniqueArtworks(
    cards
      .filter(
        (c) =>
          c.set === setCode &&
          !isToken(c) &&
          /\bLand\b/.test(c.typeLine) &&
          frontImages(c) !== undefined,
      )
      .sort(byNumber),
  );
}

/** Les cartes représentatives listées par la fiche, dans l'ordre de la fiche. */
export function representativeCards(cards: readonly Card[], keys: readonly string[]): Card[] {
  const byKey = new Map(cards.map((c) => [backdropKey(c), c]));
  return uniqueArtworks(
    keys.map((k) => byKey.get(k)).filter((c): c is Card => c !== undefined && !!frontImages(c)),
  );
}

export interface BannerChoice {
  source: BannerSource;
  display: DisplayMode;
  /** Graine du tirage. */
  seed: number;
}

export interface BannerResult {
  /** La source vraiment utilisée (une source vide passe la main à la suivante). */
  source: BannerSource;
  /**
   * Les cartes montrées : une seule, ou, quand ça défile, toutes celles de la source, dans
   * l'ordre du tapis roulant (mélangé par la graine : la redemander en change l'ordre).
   */
  cards: Card[];
  scrolling: boolean;
  /** Combien d'illustrations la source propose en tout. */
  available: number;
}

/**
 * La place tombée sur un tirage `roll` (entre 0 et 1) quand chaque place occupe une part de
 * [0, 1[ proportionnelle à son poids (négatif compté comme nul) ; -1 si tous sont nuls.
 */
function weightedIndex(weights: readonly number[], roll: number): number {
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (total <= 0) return -1;
  let rest = Math.min(Math.max(roll, 0), 1 - Number.EPSILON) * total;
  for (const [i, w] of weights.entries()) {
    rest -= Math.max(0, w);
    if (rest < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Les cartes de la source dans l'ordre du tapis roulant : mélangées par la graine (0 à 1).
 * Avec des poids (`weightOf`), chaque place, de la tête à la queue, est tirée au prorata des
 * poids parmi les cartes qui restent : une carte de poids 3 passe en tête trois fois plus
 * souvent qu'une carte de poids 1, et toutes restent sur le tapis. Des poids tous égaux
 * donnent le même mélange que sans poids ; des poids tous nuls laissent le reste dans l'ordre.
 */
export function conveyorOrder<T>(
  pool: readonly T[],
  seed: number,
  weightOf?: (item: T) => number,
): T[] {
  const random = seededRandom(Math.floor(seed * 2 ** 32));
  const weights = weightOf ? pool.map((item) => Math.max(0, weightOf(item))) : [];
  if (!weightOf || weights.every((w) => w === weights[0])) return shuffled(pool, random);
  const rest = pool.map((item, i) => ({ item, weight: weights[i] ?? 0 }));
  const order: T[] = [];
  while (rest.length > 0) {
    const i = weightedIndex(
      rest.map((r) => r.weight),
      random(),
    );
    if (i < 0) break;
    order.push(...rest.splice(i, 1).map((r) => r.item));
  }
  return [...order, ...rest.map((r) => r.item)];
}

/** La place de l'illustration qui suit celle-ci, en revenant au début après la dernière. */
export function nextOnConveyor(index: number, length: number): number {
  return length > 0 ? (index + 1) % length : 0;
}

/** Une place du tapis roulant : sa position (un compteur sans fin) et l'illustration posée. */
export interface ConveyorPlace {
  /**
   * Où elle est sur le tapis depuis le départ : elle ne change pas tant que l'illustration
   * reste posée (la clé de son élément, pour ne pas la recharger).
   */
  position: number;
  /** La place de l'illustration dans l'ordre du tapis (`position` modulo leur nombre). */
  index: number;
}

/**
 * La fenêtre du tapis roulant : les `size` illustrations posées à la suite à partir de la
 * position `start` (un compteur qui grandit sans fin : une illustration sortie de l'écran le fait
 * avancer). Après la dernière, on revient à la première ; une source plus courte que la fenêtre
 * s'y répète. Les illustrations `skipped` (une image cassée) sont passées sans changer la
 * position des autres : celles posées avant ne bougent pas, et une illustration écartée hors de
 * la fenêtre ne change rien à ce qu'on voit.
 */
export function conveyorWindow(
  start: number,
  size: number,
  length: number,
  skipped: ReadonlySet<number> = new Set(),
): ConveyorPlace[] {
  if (length <= 0 || size <= 0) return [];
  let kept = 0;
  for (let i = 0; i < length; i++) if (!skipped.has(i)) kept += 1;
  if (kept === 0) return [];
  const places: ConveyorPlace[] = [];
  let position = Math.floor(start);
  let index = ((position % length) + length) % length;
  while (places.length < size) {
    if (!skipped.has(index)) places.push({ position, index });
    position += 1;
    index = nextOnConveyor(index, length);
  }
  return places;
}

/**
 * La position de tête une fois la première illustration de la fenêtre sortie : celle de
 * l'illustration gardée qui la suit (une écartée est passée).
 */
export function conveyorAdvance(
  start: number,
  length: number,
  skipped: ReadonlySet<number> = new Set(),
): number {
  return conveyorWindow(start, 2, length, skipped)[1]?.position ?? Math.floor(start) + 1;
}

/**
 * Les illustrations du bandeau. « Mes favorites » : les cartes étoilées de l'extension (les
 * mêmes que pour la Partie) ; sans étoile, celles de sa fiche ; sans fiche, ses cartes
 * marquantes (décision de Hugo, 21 décembre 2026), et ses terrains s'il n'en a aucune. « Une
 * carte choisie », tant qu'aucune ne l'est, attend sur les favorites. Les terrains (une
 * extension sans terrain propre) passent aux cartes marquantes. « Mon image » ne donne aucune
 * carte : l'écran montre l'image importée, s'il y en a une, sinon les terrains. Quelle que soit
 * la source, on montre une illustration tirée au hasard, ou toutes, l'une après l'autre, sur un
 * tapis roulant dont la graine mélange l'ordre.
 */
export function bannerCards(
  cards: readonly Card[],
  setCode: string,
  choice: BannerChoice,
  options: {
    /** Les cartes étoilées de l'extension. */
    favorites?: readonly string[] | undefined;
    /** Les cartes représentatives de sa fiche, à défaut d'étoile. */
    representatives?: readonly string[] | undefined;
    /** La carte choisie dans la galerie (source « Une carte choisie »). */
    chosen?: string | null | undefined;
    /**
     * Les mots-clés de l'extension (voir `setKeywords`) : parmi les cartes marquantes (la
     * source, ou le repli des favorites et des terrains), une carte dont le nom en contient un
     * sort `KEYWORD_WEIGHT` fois plus souvent, seule ou en tête du tapis roulant.
     */
    keywords?: readonly string[] | undefined;
  } = {},
): BannerResult {
  const hasKeyword = keywordMatcher(options.keywords ?? []);
  const keywordWeight = (card: Card) => (hasKeyword(card) ? KEYWORD_WEIGHT : 1);
  const present = (
    pool: Card[],
    source: BannerSource,
    weightOf?: (card: Card) => number,
  ): BannerResult => {
    if (choice.display === 'scroll' && pool.length > 1) {
      return {
        source,
        cards: conveyorOrder(pool, choice.seed, weightOf),
        scrolling: true,
        available: pool.length,
      };
    }
    // Une seule illustration : tirée au prorata des poids (les marquantes avec un mot-clé
    // sortent plus souvent). En défilement, toutes passent, mais les mêmes poids les mettent
    // plus souvent en tête du tapis (voir `conveyorOrder`).
    const card = weightOf
      ? pickWeightedBySeed(pool, choice.seed, weightOf)
      : pickBySeed(pool, choice.seed);
    return { source, cards: card ? [card] : [], scrolling: false, available: pool.length };
  };
  const emblematic = () => backdropPool(cards, setCode, [], 'emblematic').cards;
  const lands = (): BannerResult => {
    const pool = landCards(cards, setCode);
    return pool.length > 0
      ? present(pool, 'lands')
      : present(emblematic(), 'emblematic', keywordWeight);
  };
  const favoritesOrSheet = (): BannerResult => {
    const starred = representativeCards(cards, options.favorites ?? []);
    if (starred.length > 0) return present(starred, 'favorites');
    const listed = representativeCards(cards, options.representatives ?? []);
    if (listed.length > 0) return present(listed, 'favorites');
    // Ni étoile ni fiche : les marquantes en attendant (les terrains, s'il n'y en a aucune).
    const marked = emblematic();
    return marked.length > 0 ? present(marked, 'emblematic', keywordWeight) : lands();
  };
  switch (choice.source) {
    case 'chosen': {
      // Un choix fixe : toujours cette carte, sans défilement. Pas encore choisie (ou disparue) :
      // les favorites en attendant.
      const card = options.chosen ? representativeCards(cards, [options.chosen])[0] : undefined;
      return card
        ? { source: 'chosen', cards: [card], scrolling: false, available: 1 }
        : favoritesOrSheet();
    }
    case 'favorites':
      return favoritesOrSheet();
    case 'emblematic':
      return present(emblematic(), 'emblematic', keywordWeight);
    case 'all':
      return present(uniqueArtworks(backdropCandidates(cards, setCode)), 'all');
    case 'lands':
    case 'image':
      return lands();
  }
}

/**
 * Poids, parmi les cartes marquantes, d'une carte dont le nom contient un mot-clé de
 * l'extension (« Spider-Man », « Gandalf ») : elle sort autant de fois plus souvent.
 */
export const KEYWORD_WEIGHT = 3;

/**
 * La carte que donne une graine (entre 0 et 1) parmi des cartes pondérées : chaque carte
 * occupe une part de [0, 1[ proportionnelle à son poids. Tous les poids valant 1, c'est
 * `pickBySeed`.
 */
export function pickWeightedBySeed(
  pool: readonly Card[],
  seed: number,
  weightOf: (card: Card) => number,
): Card | undefined {
  const i = weightedIndex(pool.map(weightOf), seed);
  return i < 0 ? pickBySeed(pool, seed) : pool[i];
}

/** Les artistes de cartes, chacun une fois, dans l'ordre (pour le crédit d'une bande). */
export function artistsOf(cards: readonly Card[]): string[] {
  return [...new Set(cards.map(artistOf).filter((a): a is string => a !== undefined))];
}

/**
 * Les cartes qui évoquent une extension : celles dont le nom contient un de ses mots-clés
 * (même test que le bandeau et les sachets, `keywordMatcher`), parmi les cartes qui peuvent
 * orner un fond (ni jeton ni terrain de base, une impression par illustration). Ce sont elles
 * qui sortent plus souvent dans « Marquantes » et que les sachets d'un scellé préfèrent. Les
 * marquantes d'abord (rares, mythiques, légendaires…), puis les autres, chacune dans l'ordre du
 * catalogue.
 */
export function keywordCards(
  cards: readonly Card[],
  setCode: string,
  keywords: readonly string[],
): Card[] {
  const hasKeyword = keywordMatcher(keywords);
  const found = backdropCandidates(cards, setCode).filter(hasKeyword);
  return [...found.filter(isEmblematic), ...found.filter((c) => !isEmblematic(c))];
}
