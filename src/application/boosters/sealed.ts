import { poolSize, sameContents, type Pool } from '../../domain/collection/pool';
import type { PoolUseCases } from '../collection/pools';
import type { Clock } from '../ports/clock';
import { SEALED_BOOSTERS, type OpenSealedResult, type SealedOpening } from './open-sealed';

/*
 * Cas d'usage du scellé simulé : commencer un scellé (6 boosters ouverts avec une graine neuve,
 * rangés tout de suite dans un lot « simulé » de l'extension) et le rejouer (rouvrir les mêmes
 * boosters à partir de la graine gardée dans le lot, sans créer de lot).
 */

/** Ouvre les boosters d'une extension (voir `createOpenSealed`). */
export type OpenSealed = (
  setCode: string,
  options?: { count?: number; seed?: string },
) => Promise<OpenSealedResult>;

export type StartSealedResult =
  | { kind: 'started'; poolId: string; pool: Pool; opening: SealedOpening }
  /** L'extension n'a pas de profil de booster : rien n'est ouvert, aucun lot n'est créé. */
  | { kind: 'no-profile' }
  /**
   * Les boosters sortent sans aucune carte : rien, parmi les cartes chargées de l'extension,
   * ne répond à son profil (liste de cartes vide ou inattendue). Aucun lot vide n'est créé.
   */
  | { kind: 'empty' };

export type ReplaySealedResult =
  | { kind: 'replayed'; pool: Pool; opening: SealedOpening }
  /** Le lot n'a pas de graine (lot réel, ou simulé avant le schéma 3) : rien à rejouer. */
  | { kind: 'no-seed'; pool: Pool }
  /** L'extension du lot n'a plus de profil de booster. */
  | { kind: 'no-profile'; pool: Pool }
  /**
   * Le lot n'a aucune carte (créé vide avant le garde-fou de l'ouverture, quand rien ne
   * répondait au profil, ou vidé à la main) : on ne montre ni six sachets vides, ni des
   * boosters qui ne seraient pas les siens.
   */
  | { kind: 'empty'; pool: Pool }
  /**
   * La graine ne redonne plus les cartes du lot : la liste des cartes de l'extension a changé
   * depuis l'ouverture (impressions françaises publiées, cartes ajoutées, profil corrigé), ou
   * le lot a été modifié à la main. On ne montre pas des boosters qui ne sont pas ceux du lot.
   */
  | { kind: 'changed'; pool: Pool };

export interface SealedUseCases {
  /** Vrai si l'extension a un profil de booster (on peut y simuler un scellé). */
  hasProfile(setCode: string): boolean;
  /**
   * L'adresse de la source des taux du profil de l'extension, à citer avec « simulation
   * approximative » ; `undefined` sans profil.
   */
  sourceOf(setCode: string): string | undefined;
  /**
   * Ouvre 6 boosters avec une graine neuve et crée aussitôt le lot simulé qui les garde ; aucun
   * lot si les boosters sortent sans aucune carte.
   */
  start(setCode: string): Promise<StartSealedResult>;
  /**
   * Rouvre les boosters d'un lot simulé, à l'identique, grâce à sa graine ; seulement s'ils
   * redonnent exactement les cartes du lot, et jamais pour un lot sans carte.
   */
  replay(poolId: string): Promise<ReplaySealedResult>;
}

/** Nom d'un lot de scellé simulé : « Scellé simulé du 21/12 » (date de l'appareil). */
export function sealedPoolName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Scellé simulé du ${two(date.getDate())}/${two(date.getMonth() + 1)}`;
}

/** Vrai si aucun des boosters ouverts ne contient de carte. */
export function isEmptyOpening(opening: Pick<SealedOpening, 'boosters'>): boolean {
  return opening.boosters.every((booster) => booster.length === 0);
}

export function createSealedUseCases(deps: {
  openSealed: OpenSealed;
  hasProfile: (setCode: string) => boolean;
  /** La source des taux du profil d'une extension (voir `BoosterProfile.source`). */
  sourceOf?: ((setCode: string) => string | undefined) | undefined;
  pools: Pick<PoolUseCases, 'get' | 'createSimulated'>;
  clock: Clock;
}): SealedUseCases {
  return {
    hasProfile: (setCode) => deps.hasProfile(setCode.toLowerCase()),
    sourceOf: (setCode) => deps.sourceOf?.(setCode.toLowerCase()),
    async start(setCode) {
      const result = await deps.openSealed(setCode, { count: SEALED_BOOSTERS });
      if (result.kind !== 'opened') return { kind: 'no-profile' };
      const { opening } = result;
      if (isEmptyOpening(opening)) return { kind: 'empty' };
      // Le lot est créé dès l'ouverture : quitter l'écran en cours de route ne perd rien.
      const pool = await deps.pools.createSimulated({
        set: opening.setCode,
        extraSets: opening.extraSets,
        name: sealedPoolName(deps.clock.now()),
        cards: opening.entries,
        seed: opening.seed,
      });
      return { kind: 'started', poolId: pool.id, pool, opening };
    },
    async replay(poolId) {
      const pool = await deps.pools.get(poolId);
      if (pool.seed === undefined) return { kind: 'no-seed', pool };
      const result = await deps.openSealed(pool.set, {
        count: SEALED_BOOSTERS,
        seed: pool.seed,
      });
      if (result.kind !== 'opened') return { kind: 'no-profile', pool };
      if (poolSize(pool.cards) === 0) return { kind: 'empty', pool };
      // Les boosters dépendent de la liste des cartes chargée maintenant : si elle a changé,
      // la même graine donne d'autres cartes que celles du lot.
      return sameContents(result.opening.entries, pool.cards)
        ? { kind: 'replayed', pool, opening: result.opening }
        : { kind: 'changed', pool };
    },
  };
}
