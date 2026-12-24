import { vi } from 'vitest';
import type {
  CardCatalog,
  CardFetchOptions,
  CardFetchProgress,
  CardFetchStageProgress,
} from '../application/ports/card-catalog';
import type { Card } from '../domain/cards/card';

/** Un téléchargement demandé au catalogue, qu'un test fait avancer à la main. */
export interface ManualFetch {
  setCode: string;
  bonus: readonly string[];
  /** Fait dire au catalogue où il en est, avec les cartes déjà affichables. */
  tell: (progress: CardFetchProgress, cards: Card[]) => void;
  /** Le téléchargement réussit : la liste complète. */
  finish: (cards: Card[]) => void;
  /** Le téléchargement s'arrête en route. */
  fail: (error: unknown) => void;
}

/**
 * Un catalogue de cartes sans réseau, que le test fait répondre à la main : chaque appel de
 * `fetchSetCards` s'ajoute à `fetches`, et attend qu'on le fasse avancer, finir ou échouer.
 */
export function manualCatalog() {
  const fetches: ManualFetch[] = [];
  const fetchSetCards = vi.fn(
    (setCode: string, bonus: readonly string[] = [], options: CardFetchOptions = {}) =>
      new Promise<Card[]>((resolve, reject) => {
        fetches.push({
          setCode,
          bonus,
          tell: (progress, cards) => options.onProgress?.(progress, cards),
          finish: resolve,
          fail: reject,
        });
      }),
  );
  const catalog: CardCatalog = { fetchSetCards };
  return { catalog, fetchSetCards, fetches };
}

/** Une recherche dont aucune réponse n'est arrivée. */
export const WAITING_STAGE: CardFetchStageProgress = {
  status: 'waiting',
  cardsReceived: 0,
  cardsExpected: undefined,
  pagesReceived: 0,
  pagesExpected: undefined,
};

/**
 * L'état fictif d'une recherche : « 175 fiches reçues sur 409, page 1 sur 3 » s'écrit
 * `fakeStage(175, 409, 1, 3)`. Elle est finie quand tout est reçu.
 */
export function fakeStage(
  cardsReceived: number,
  cardsExpected: number,
  pagesReceived: number,
  pagesExpected: number,
): CardFetchStageProgress {
  return {
    status: pagesReceived >= pagesExpected ? 'done' : 'running',
    cardsReceived,
    cardsExpected,
    pagesReceived,
    pagesExpected,
  };
}

/** Un avancement fictif : l'état des fiches anglaises, puis celui des françaises. */
export function fakeProgress(
  english: CardFetchStageProgress = WAITING_STAGE,
  french: CardFetchStageProgress = WAITING_STAGE,
): CardFetchProgress {
  return { stage: english.status === 'done' ? 'french' : 'english', english, french };
}
