import { frontImages, isToken, type Card } from '../cards/card';
import { backdropKey, backdropPool, illustrationKey, pickBySeed } from '../game/card-backdrop';

/*
 * Le bandeau en tête d'une extension : quelles illustrations y mettre. Fonctions pures ; le
 * hasard est piloté par une graine (entre 0 et 1), pour qu'un bandeau ne change pas à chaque
 * affichage, seulement quand on redemande le hasard.
 */

/** D'où viennent les illustrations du bandeau. */
export type BannerSource = 'representatives' | 'lands' | 'emblematic' | 'favorites' | 'image';

export const BANNER_SOURCES: readonly BannerSource[] = [
  'representatives',
  'lands',
  'emblematic',
  'favorites',
  'image',
];

/** Les terrains : un seul, tiré au hasard, ou tous à la suite, qui défilent. */
export type LandMode = 'one' | 'scroll';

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
  lands: LandMode;
  /** Graine du tirage. */
  seed: number;
}

export interface BannerResult {
  /** La source vraiment utilisée (une source vide passe la main à la suivante). */
  source: BannerSource;
  /** Les cartes montrées : une seule, ou plusieurs qui défilent. */
  cards: Card[];
  scrolling: boolean;
}

/**
 * Les illustrations du bandeau. Une source sans carte passe la main : les représentatives (sans
 * fiche) aux terrains, les favorites (sans étoile) aux terrains, les terrains (une extension
 * sans terrain propre) aux cartes marquantes. « Mon image » ne donne aucune carte : l'écran
 * montre l'image importée, s'il y en a une, sinon les terrains.
 */
export function bannerCards(
  cards: readonly Card[],
  setCode: string,
  choice: BannerChoice,
  options: {
    representatives?: readonly string[] | undefined;
    favorites?: readonly string[] | undefined;
  } = {},
): BannerResult {
  const one = (pool: Card[], source: BannerSource): BannerResult => {
    const card = pickBySeed(pool, choice.seed);
    return { source, cards: card ? [card] : [], scrolling: false };
  };
  const lands = (): BannerResult => {
    const pool = landCards(cards, setCode);
    if (pool.length === 0) return one(backdropPool(cards, setCode).cards, 'emblematic');
    if (choice.lands === 'scroll' && pool.length > 1) {
      return { source: 'lands', cards: pool, scrolling: true };
    }
    return one(pool, 'lands');
  };
  switch (choice.source) {
    case 'representatives': {
      const pool = representativeCards(cards, options.representatives ?? []);
      return pool.length > 0 ? one(pool, 'representatives') : lands();
    }
    case 'emblematic':
      return one(backdropPool(cards, setCode).cards, 'emblematic');
    case 'favorites': {
      const pool = backdropPool(cards, setCode, options.favorites ?? []);
      return pool.kind === 'favorites' ? one(pool.cards, 'favorites') : lands();
    }
    case 'lands':
    case 'image':
      return lands();
  }
}

/** Les artistes de cartes, chacun une fois, dans l'ordre (pour le crédit d'une bande). */
export function artistsOf(cards: readonly Card[]): string[] {
  return [...new Set(cards.map((c) => c.artist).filter((a): a is string => a !== undefined))];
}
