import { frontImages, isToken, type Card } from '../cards/card';
import {
  backdropCandidates,
  backdropKey,
  backdropPool,
  illustrationKey,
  pickBySeed,
} from '../game/card-backdrop';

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

/** Au plus autant d'illustrations à la suite dans une bande qui défile. */
export const MAX_SCROLLING = 24;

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
  /** Les cartes montrées : une seule, ou plusieurs qui défilent. */
  cards: Card[];
  scrolling: boolean;
  /**
   * Combien d'illustrations la source propose en tout. Au-delà de `MAX_SCROLLING`, la graine
   * choisit où commence la bande : la redemander en change l'ordre.
   */
  available: number;
}

/**
 * Les illustrations du bandeau. « Mes favorites » : les cartes étoilées de l'extension (les
 * mêmes que pour la Partie) ; sans étoile, celles de sa fiche ; sans fiche, ses terrains. Les
 * terrains (une extension sans terrain propre) passent aux cartes marquantes. « Mon image » ne
 * donne aucune carte : l'écran montre l'image importée, s'il y en a une, sinon les terrains.
 * Quelle que soit la source, on montre une illustration tirée au hasard, ou toutes à la suite,
 * qui défilent (au plus `MAX_SCROLLING`, à partir d'un point que donne la graine).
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
  } = {},
): BannerResult {
  const present = (pool: Card[], source: BannerSource): BannerResult => {
    if (choice.display === 'scroll' && pool.length > 1) {
      const start = pool.length > MAX_SCROLLING ? Math.floor(choice.seed * pool.length) : 0;
      const rotated = [...pool.slice(start), ...pool.slice(0, start)];
      return {
        source,
        cards: rotated.slice(0, MAX_SCROLLING),
        scrolling: true,
        available: pool.length,
      };
    }
    const card = pickBySeed(pool, choice.seed);
    return { source, cards: card ? [card] : [], scrolling: false, available: pool.length };
  };
  const lands = (): BannerResult => {
    const pool = landCards(cards, setCode);
    return pool.length > 0
      ? present(pool, 'lands')
      : present(backdropPool(cards, setCode).cards, 'emblematic');
  };
  const favoritesOrSheet = (): BannerResult => {
    const starred = representativeCards(cards, options.favorites ?? []);
    if (starred.length > 0) return present(starred, 'favorites');
    const listed = representativeCards(cards, options.representatives ?? []);
    return listed.length > 0 ? present(listed, 'favorites') : lands();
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
      return present(backdropPool(cards, setCode, [], 'emblematic').cards, 'emblematic');
    case 'all':
      return present(uniqueArtworks(backdropCandidates(cards, setCode)), 'all');
    case 'lands':
    case 'image':
      return lands();
  }
}

/** Les artistes de cartes, chacun une fois, dans l'ordre (pour le crédit d'une bande). */
export function artistsOf(cards: readonly Card[]): string[] {
  return [...new Set(cards.map((c) => c.artist).filter((a): a is string => a !== undefined))];
}
