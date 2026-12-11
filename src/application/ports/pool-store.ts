import type { Pool } from '../../domain/collection/pool';

/** Port : stockage local des lots de cartes. */
export interface PoolStore {
  /** Lots d'une extension, ou tous les lots si aucune extension n'est donnée. */
  list(setCode?: string): Promise<Pool[]>;
  get(id: string): Promise<Pool | null>;
  save(pool: Pool): Promise<void>;
  remove(id: string): Promise<void>;
}
