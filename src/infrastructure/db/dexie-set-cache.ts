import type { CachedSets, SetCache } from '../../application/ports/set-cache';
import type { CompagnonDatabase } from './database';

/** Clé de la date du dernier téléchargement de la liste, dans la table `meta`. */
export const SETS_FETCHED_AT_KEY = 'sets.fetchedAt';

/** Adaptateur : réalise le port SetCache avec IndexedDB (Dexie). */
export class DexieSetCache implements SetCache {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async read(): Promise<CachedSets | null> {
    return this.db.transaction('r', this.db.sets, this.db.meta, async () => {
      const meta = await this.db.meta.get(SETS_FETCHED_AT_KEY);
      if (!meta) {
        return null;
      }
      const fetchedAt = new Date(meta.value);
      if (Number.isNaN(fetchedAt.getTime())) {
        return null;
      }
      return { sets: await this.db.sets.toArray(), fetchedAt };
    });
  }

  async write({ sets, fetchedAt }: CachedSets): Promise<void> {
    // Tout ou rien : la liste et sa date changent ensemble.
    await this.db.transaction('rw', this.db.sets, this.db.meta, async () => {
      await this.db.sets.clear();
      await this.db.sets.bulkPut(sets);
      await this.db.meta.put({ key: SETS_FETCHED_AT_KEY, value: fetchedAt.toISOString() });
    });
  }
}
