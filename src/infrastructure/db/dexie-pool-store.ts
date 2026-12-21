import type { PoolStore } from '../../application/ports/pool-store';
import { POOL_SCHEMA_VERSION, type Pool } from '../../domain/collection/pool';
import type { CompagnonDatabase, PoolRecord } from './database';

const toPool = (r: PoolRecord): Pool => ({
  schemaVersion: POOL_SCHEMA_VERSION,
  id: r.id,
  name: r.name,
  set: r.set,
  // Un lot de la version 1 (pas encore migré) n'a pas d'extension complémentaire.
  extraSets: [...(r.extraSets ?? [])],
  origin: r.origin,
  // Un lot d'avant le schéma 3, ou un lot réel, n'a pas de graine.
  ...(typeof r.seed === 'string' && r.seed !== '' ? { seed: r.seed } : {}),
  createdAt: new Date(r.createdAt),
  updatedAt: new Date(r.updatedAt),
  // Copie champ par champ : on ne range jamais rien d'autre qu'un identifiant et une quantité.
  cards: r.cards.map(({ cardId, qty }) => ({ cardId, qty })),
});

const toRecord = (p: Pool): PoolRecord => ({
  schemaVersion: p.schemaVersion,
  id: p.id,
  name: p.name,
  set: p.set,
  extraSets: [...p.extraSets],
  origin: p.origin,
  ...(p.seed === undefined ? {} : { seed: p.seed }),
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
  cards: p.cards.map(({ cardId, qty }) => ({ cardId, qty })),
});

/** Adaptateur : réalise le port PoolStore avec la table `pools`. */
export class DexiePoolStore implements PoolStore {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async list(setCode?: string): Promise<Pool[]> {
    const records =
      setCode === undefined
        ? await this.db.pools.toArray()
        : await this.db.pools.where('set').equals(setCode).toArray();
    return records.map(toPool);
  }

  async get(id: string): Promise<Pool | null> {
    const record = await this.db.pools.get(id);
    return record ? toPool(record) : null;
  }

  async save(pool: Pool): Promise<void> {
    await this.db.pools.put(toRecord(pool));
  }

  async remove(id: string): Promise<void> {
    await this.db.pools.delete(id);
  }
}
