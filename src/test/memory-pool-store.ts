import type { PoolStore } from '../application/ports/pool-store';
import type { Pool } from '../domain/collection/pool';

/** Stockage des lots en mémoire, pour les tests. */
export class MemoryPoolStore implements PoolStore {
  readonly pools = new Map<string, Pool>();

  list(setCode?: string): Promise<Pool[]> {
    return Promise.resolve(
      [...this.pools.values()].filter((p) => setCode === undefined || p.set === setCode),
    );
  }

  get(id: string): Promise<Pool | null> {
    return Promise.resolve(this.pools.get(id) ?? null);
  }

  save(pool: Pool): Promise<void> {
    this.pools.set(pool.id, pool);
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.pools.delete(id);
    return Promise.resolve();
  }
}

/** Identifiants « lot-1 », « lot-2 »… */
export function sequentialIds(prefix = 'lot') {
  let n = 0;
  return {
    next: () => {
      n += 1;
      return `${prefix}-${String(n)}`;
    },
  };
}
