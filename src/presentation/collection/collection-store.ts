import { createStore } from 'zustand/vanilla';
import type { PoolUseCases } from '../../application/collection/pools';
import type { ImportedPool } from '../../application/ports/pool-file-codec';
import {
  mergeEntries,
  ownedPools,
  poolSize,
  type Pool,
  type PoolEntry,
} from '../../domain/collection/pool';

export interface CollectionState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Tous les lots, toutes extensions : quelques Ko, chargés une fois. */
  pools: Pool[];
  load: () => Promise<void>;
  create: (set: string, name: string) => Promise<Pool>;
  rename: (id: string, name: string) => Promise<void>;
  add: (id: string, cardId: string, count?: number) => Promise<void>;
  setQuantity: (id: string, cardId: string, qty: number) => Promise<void>;
  addExtraSet: (id: string, setCode: string) => Promise<void>;
  removeExtraSet: (id: string, setCode: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Remet un lot supprimé tel qu'il était (« Annuler »). */
  restore: (pool: Pool) => Promise<void>;
  importPool: (file: ImportedPool) => Promise<Pool>;
  /** Range dans la liste un lot créé ailleurs (le lot d'un scellé simulé), ou le remplace. */
  track: (pool: Pool) => void;
}

/** Lots d'une extension, le plus récent d'abord, lots simulés compris. */
export function poolsOfSet(state: Pick<CollectionState, 'pools'>, setCode: string): Pool[] {
  return state.pools.filter((p) => p.set === setCode);
}

/**
 * Les cartes possédées d'une extension : la somme de ses lots réels. Les lots simulés (scellés)
 * n'en font pas partie : ce ne sont pas des cartes qu'on a en main.
 */
export function collectionOfSet(
  state: Pick<CollectionState, 'pools'>,
  setCode: string,
): PoolEntry[] {
  return mergeEntries(ownedPools(poolsOfSet(state, setCode)).map((p) => p.cards));
}

/** Nombre de cartes possédées par extension (lots réels seulement). */
export function cardCountBySet(pools: readonly Pool[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const pool of ownedPools(pools)) {
    counts.set(pool.set, (counts.get(pool.set) ?? 0) + poolSize(pool.cards));
  }
  return counts;
}

/** Store de « Mes cartes » ; il reçoit les cas d'usage en paramètre. */
export function createCollectionStore(pools: PoolUseCases) {
  return createStore<CollectionState>()((set, get) => {
    const put = (pool: Pool) => {
      set((s) => {
        const others = s.pools.filter((p) => p.id !== pool.id);
        return {
          pools: [...others, pool].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
        };
      });
    };

    return {
      status: 'idle',
      pools: [],

      async load() {
        if (get().status === 'loading' || get().status === 'ready') return;
        set({ status: 'loading' });
        try {
          set({ status: 'ready', pools: await pools.list() });
        } catch {
          set({ status: 'error' });
        }
      },

      async create(setCode, name) {
        const pool = await pools.create({ set: setCode, name });
        put(pool);
        return pool;
      },
      async rename(id, name) {
        put(await pools.rename(id, name));
      },
      async add(id, cardId, count = 1) {
        put(await pools.add(id, cardId, count));
      },
      async setQuantity(id, cardId, qty) {
        put(await pools.setQuantity(id, cardId, qty));
      },
      async addExtraSet(id, setCode) {
        put(await pools.addExtraSet(id, setCode));
      },
      async removeExtraSet(id, setCode) {
        put(await pools.removeExtraSet(id, setCode));
      },
      async remove(id) {
        await pools.remove(id);
        set((s) => ({ pools: s.pools.filter((p) => p.id !== id) }));
      },
      async restore(pool) {
        put(await pools.restore(pool));
      },
      async importPool(file) {
        const pool = await pools.importPool(file);
        put(pool);
        return pool;
      },
      track: put,
    };
  });
}

export type CollectionStore = ReturnType<typeof createCollectionStore>;
