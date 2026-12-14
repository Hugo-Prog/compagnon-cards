import { useEffect, useMemo, useState } from 'react';
import {
  extraSetsOf,
  mergeEntries,
  resolvePool,
  type PoolCard,
} from '../../domain/collection/pool';
import {
  createDeckAnalyzer,
  recommendDecks,
  type DeckAnalyzer,
  type DeckProposal,
} from '../../domain/recommendation/deck-proposals';
import { useCollectionStore } from '../app/services';
import { useCardsOfSets } from '../cards/use-set-cards';
import { poolsOfSet } from '../collection/collection-store';

/**
 * La réserve d'une extension : toutes les cartes de ses lots, avec leur carte complète.
 * La graine ne dépend que de l'extension et des lots, pour que les propositions se rejouent.
 */
export function useReserve(setCode: string) {
  const collectionStatus = useCollectionStore((s) => s.status);
  const allPools = useCollectionStore((s) => s.pools);
  const pools = useMemo(() => poolsOfSet({ pools: allPools }, setCode), [allPools, setCode]);
  // Les cartes des extensions complémentaires des lots font partie de la réserve.
  const extraSets = useMemo(() => extraSetsOf(pools), [pools]);
  const loaded = useCardsOfSets(setCode, extraSets);
  const { entry, setInfo } = loaded;
  // On attend les extensions complémentaires, pour ne pas proposer deux fois de suite.
  const cards = loaded.extrasLoading ? undefined : loaded.cards;
  const reserve = useMemo<PoolCard[]>(
    () => (cards ? resolvePool(mergeEntries(pools.map((p) => p.cards)), cards) : []),
    [pools, cards],
  );
  const poolIds = useMemo(() => pools.map((p) => p.id).sort(), [pools]);
  const seed = `${setCode}:${poolIds.join(',')}`;
  const analyzer = useMemo<DeckAnalyzer>(() => createDeckAnalyzer(reserve, seed), [reserve, seed]);
  const ready = cards !== undefined && collectionStatus === 'ready';
  return { entry, setInfo, cards, reserve, poolIds, seed, analyzer, ready };
}

/** Dernières propositions calculées, pour ne pas les recalculer en passant d'un écran à l'autre. */
const cache = new Map<string, DeckProposal[]>();
const CACHE_SIZE = 4;

const keyOf = (reserve: readonly PoolCard[], seed: string) =>
  `${seed}|${reserve.map((p) => `${p.card.id}:${String(p.qty)}`).join(',')}`;

/**
 * Les trois decks proposés pour une réserve. Le calcul prend une fraction de seconde : il
 * démarre juste après l'affichage, pour que l'écran montre d'abord « Calcul en cours ».
 */
export function useProposals(
  reserve: readonly PoolCard[],
  seed: string,
  enabled: boolean,
): DeckProposal[] | null {
  const key = keyOf(reserve, seed);
  const [result, setResult] = useState<{ key: string; proposals: DeckProposal[] } | null>(null);
  const cached = cache.get(key);

  useEffect(() => {
    if (!enabled || cache.has(key)) return;
    const timer = setTimeout(() => {
      const proposals = recommendDecks(reserve, seed);
      cache.set(key, proposals);
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value ?? '');
      setResult({ key, proposals });
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [enabled, key, reserve, seed]);

  if (!enabled) return null;
  return cached ?? (result?.key === key ? result.proposals : null);
}
