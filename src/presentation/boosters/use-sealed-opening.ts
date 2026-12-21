import { useEffect, useState } from 'react';
import type { SealedOpening } from '../../application/boosters/open-sealed';
import { PoolNotFoundError } from '../../application/collection/pools';
import type { Pool } from '../../domain/collection/pool';
import { useServices } from '../app/services';
import { rememberedOpening } from './sealed-session';

/*
 * Les boosters d'un lot simulé, pour l'écran d'ouverture : ceux calculés en commençant le
 * scellé (gardés le temps de la visite), sinon rouverts à l'identique grâce à la graine du lot
 * (écran rechargé, lien gardé).
 */

export type SealedOpeningState =
  | { status: 'loading' }
  | { status: 'ready'; pool: Pool | undefined; opening: SealedOpening }
  /** Le lot n'existe pas (ou plus). */
  | { status: 'missing' }
  /** Le lot n'a pas de graine (lot réel, ou simulé avant la v0.5) : rien à rouvrir. */
  | { status: 'no-seed'; pool: Pool }
  /** L'extension du lot n'a plus de profil de booster. */
  | { status: 'no-profile'; pool: Pool }
  /** Le lot n'a aucune carte (créé vide avant le garde-fou, ou vidé) : rien à rouvrir. */
  | { status: 'empty'; pool: Pool }
  /** Les boosters rouverts ne redonnent plus les cartes du lot (voir `ReplaySealedResult`). */
  | { status: 'changed'; pool: Pool }
  /** Les cartes de l'extension n'ont pas pu être chargées (hors ligne, jamais ouverte). */
  | { status: 'error' };

export function useSealedOpening(poolId: string): SealedOpeningState {
  const { sealed } = useServices();
  const [state, setState] = useState<{ poolId: string; value: SealedOpeningState } | null>(null);
  const remembered = rememberedOpening(poolId);

  useEffect(() => {
    if (remembered) return;
    let active = true;
    const settle = (value: SealedOpeningState) => {
      if (active) setState({ poolId, value });
    };
    sealed.replay(poolId).then(
      (result) => {
        if (result.kind === 'replayed') {
          settle({ status: 'ready', pool: result.pool, opening: result.opening });
        } else {
          settle({ status: result.kind, pool: result.pool });
        }
      },
      (error: unknown) => {
        settle({ status: error instanceof PoolNotFoundError ? 'missing' : 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [sealed, poolId, remembered]);

  if (remembered) return { status: 'ready', pool: undefined, opening: remembered };
  return state?.poolId === poolId ? state.value : { status: 'loading' };
}
