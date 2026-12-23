import { createStore } from 'zustand/vanilla';
import type { PoolUseCases } from '../../application/collection/pools';
import type { ImportedPool } from '../../application/ports/pool-file-codec';
import type { Card } from '../../domain/cards/card';
import {
  mergeEntries,
  ownedPools,
  poolSize,
  replacedCardIds,
  withCurrentIds,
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
  /**
   * À appeler avec chaque liste de cartes chargée : une carte montrée en français à la place de
   * sa jumelle anglaise y dit l'identifiant qu'elle remplace (`englishId`). Les lots qui le
   * tiennent prennent aussitôt l'identifiant d'aujourd'hui, à l'écran puis sur l'appareil, et
   * tout lot qui arrive ensuite (chargé, importé, remis) passe par la même table.
   */
  adoptCardIds: (cards: readonly Card[]) => void;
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
    /** Identifiants remplacés, appris des cartes chargées depuis l'ouverture de l'appli. */
    const replaced = new Map<string, string>();
    /**
     * Le lot sous les identifiants d'aujourd'hui de ses cartes. S'il en tenait d'anciens, il est
     * aussi enregistré ainsi : un échec n'empêche rien, l'écran est déjà juste et le lot sera
     * repris au prochain chargement.
     */
    const current = (pool: Pool): Pool => {
      const cards = withCurrentIds(pool.cards, replaced);
      if (cards === pool.cards) return pool;
      void pools.adoptCardIds(pool.id, replaced).catch(() => undefined);
      return { ...pool, cards };
    };
    const put = (stored: Pool) => {
      const pool = current(stored);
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
          set({ status: 'ready', pools: (await pools.list()).map(current) });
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
      adoptCardIds(cards) {
        let learned = false;
        for (const [former, id] of replacedCardIds(cards)) {
          if (replaced.get(former) === id) continue;
          replaced.set(former, id);
          learned = true;
        }
        if (!learned) return;
        const before = get().pools;
        const after = before.map(current);
        if (after.some((pool, i) => pool !== before[i])) set({ pools: after });
      },
    };
  });
}

export type CollectionStore = ReturnType<typeof createCollectionStore>;
