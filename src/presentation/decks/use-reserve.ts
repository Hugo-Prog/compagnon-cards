import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { isToken, type Card } from '../../domain/cards/card';
import {
  extraSetsOf,
  mergeEntries,
  ownedPools,
  resolvePool,
  type PoolCard,
} from '../../domain/collection/pool';
import {
  createDeckAnalyzer,
  recommendDecks,
  type DeckAnalyzer,
  type DeckProposal,
} from '../../domain/recommendation/deck-proposals';
import { LOT_PARAM } from '../app/paths';
import { useCollectionStore } from '../app/services';
import { useCardsOfSets } from '../cards/use-set-cards';
import { poolsOfSet } from '../collection/collection-store';

/**
 * Le lot simulé dont viennent les decks proposés (paramètre `?lot=` de l'adresse), s'il y en a
 * un ; sinon, les decks viennent des cartes possédées.
 */
export function useLotParam(): string | undefined {
  const [params] = useSearchParams();
  return params.get(LOT_PARAM) ?? undefined;
}

/**
 * Le lot simulé d'un deck gardé : celui d'où il vient, s'il a été gardé depuis les decks
 * proposés d'un scellé (un seul lot, simulé). Sinon `undefined` : les cartes possédées.
 */
export function useDeckLot(poolIds: readonly string[] | undefined): string | undefined {
  const allPools = useCollectionStore((s) => s.pools);
  if (poolIds?.length !== 1) return undefined;
  const pool = allPools.find((p) => p.id === poolIds[0]);
  return pool?.origin === 'virtual' ? pool.id : undefined;
}

/**
 * La réserve d'une extension : les cartes possédées (ses lots réels), avec leur carte
 * complète ; ou, avec `lotId`, les cartes de ce seul lot (un scellé simulé, qu'on construit à
 * partir de ses 6 boosters, sans y mêler ses vraies cartes ni d'autres scellés).
 * La graine ne dépend que de l'extension et des lots, pour que les propositions se rejouent.
 */
export function useReserve(setCode: string, lotId?: string) {
  const collectionStatus = useCollectionStore((s) => s.status);
  const allPools = useCollectionStore((s) => s.pools);
  const pools = useMemo(() => {
    const ofSet = poolsOfSet({ pools: allPools }, setCode);
    return lotId === undefined ? ownedPools(ofSet) : ofSet.filter((p) => p.id === lotId);
  }, [allPools, setCode, lotId]);
  // Les cartes des extensions complémentaires des lots font partie de la réserve.
  const extraSets = useMemo(() => extraSetsOf(pools), [pools]);
  const loaded = useCardsOfSets(setCode, extraSets);
  const { entry, setInfo } = loaded;
  // On attend les extensions complémentaires, pour ne pas proposer deux fois de suite.
  const cards = loaded.extrasLoading ? undefined : loaded.cards;
  // Les jetons ne font pas partie de la réserve : ils ne se jouent pas dans un deck.
  const reserve = useMemo<PoolCard[]>(
    () =>
      cards
        ? resolvePool(mergeEntries(pools.map((p) => p.cards)), cards).filter(
            ({ card }) => !isToken(card),
          )
        : [],
    [pools, cards],
  );
  const poolIds = useMemo(() => pools.map((p) => p.id).sort(), [pools]);
  const seed = `${setCode}:${poolIds.join(',')}`;
  // Préparé à la première utilisation (échange, deck modifié) : l'écran des propositions, qui
  // ne s'en sert pas, s'affiche ainsi plus vite.
  const analyzer = useMemo<DeckAnalyzer>(
    () => lazyAnalyzer(() => createDeckAnalyzer(reserve, seed)),
    [reserve, seed],
  );
  const ready = cards !== undefined && collectionStatus === 'ready';
  return { entry, setInfo, cards, reserve, pools, poolIds, seed, analyzer, ready };
}

/** Un analyseur construit seulement au premier appel d'une de ses méthodes. */
export function lazyAnalyzer(make: () => DeckAnalyzer): DeckAnalyzer {
  let real: DeckAnalyzer | undefined;
  const get = () => (real ??= make());
  return {
    analyze: (deck) => get().analyze(deck),
    reserve: (deck) => get().reserve(deck),
    swapOptions: (deck, cardId, limit) => get().swapOptions(deck, cardId, limit),
  };
}

/**
 * Lance `run` juste après le prochain affichage : `requestAnimationFrame` arrive juste avant
 * que l'écran soit peint, et le `setTimeout` qu'il programme passe juste après. Un simple
 * `setTimeout` pouvait passer avant l'affichage, et un long calcul le retardait alors.
 * Renvoie de quoi annuler.
 */
export function afterNextPaint(run: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (typeof requestAnimationFrame !== 'function') {
    timer = setTimeout(run, 0);
    return () => {
      clearTimeout(timer);
    };
  }
  const frame = requestAnimationFrame(() => {
    timer = setTimeout(run, 0);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

/** Des propositions, et les cartes avec lesquelles elles ont été calculées. */
interface ComputedProposals {
  /** Les cartes de la réserve, dans son ordre, telles qu'elles étaient au moment du calcul. */
  cards: readonly Card[];
  proposals: DeckProposal[];
}

/** Dernières propositions calculées, pour ne pas les recalculer en passant d'un écran à l'autre. */
const cache = new Map<string, ComputedProposals>();
const CACHE_SIZE = 4;

const keyOf = (reserve: readonly PoolCard[], seed: string) =>
  `${seed}|${reserve.map((p) => `${p.card.id}:${String(p.qty)}`).join(',')}`;

/**
 * Vrai si ces propositions ont été calculées avec les cartes de cette réserve : les mêmes
 * objets, pas seulement les mêmes identifiants. Quand des cartes fraîches remplacent celles de
 * l'appareil, les identifiants (donc la clé) ne changent pas, mais les cartes si : noms, textes,
 * images, et peut-être le choix des cartes lui-même.
 */
function madeFrom(computed: ComputedProposals, reserve: readonly PoolCard[]): boolean {
  return (
    computed.cards.length === reserve.length &&
    reserve.every((p, i) => p.card === computed.cards[i])
  );
}

/**
 * Les trois decks proposés pour une réserve. Le calcul prend une fraction de seconde : il
 * démarre juste après l'affichage, pour que l'écran montre d'abord « Calcul en cours ».
 *
 * Quand les cartes de la réserve sont remplacées sous les mêmes identifiants (cartes de
 * l'appareil, puis cartes fraîches), les decks sont recalculés avec les nouvelles ; ceux déjà
 * montrés restent à l'écran le temps du calcul, sans repasser par « Calcul en cours ».
 */
export function useProposals(
  reserve: readonly PoolCard[],
  seed: string,
  enabled: boolean,
): DeckProposal[] | null {
  const key = keyOf(reserve, seed);
  const [result, setResult] = useState<{ key: string; computed: ComputedProposals } | null>(null);
  const known = cache.get(key) ?? (result?.key === key ? result.computed : undefined);
  const upToDate = known !== undefined && madeFrom(known, reserve);

  useEffect(() => {
    if (!enabled || upToDate) return;
    return afterNextPaint(() => {
      const computed = {
        cards: reserve.map((p) => p.card),
        proposals: recommendDecks(reserve, seed),
      };
      // Retirée puis remise : elle redevient la plus récente, la dernière à être oubliée.
      cache.delete(key);
      cache.set(key, computed);
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value ?? '');
      setResult({ key, computed });
    });
  }, [enabled, upToDate, key, reserve, seed]);

  if (!enabled) return null;
  return known?.proposals ?? null;
}
