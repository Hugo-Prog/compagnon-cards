import type { CachedCards, CardStore } from '../../application/ports/card-store';
import type { CompagnonDatabase } from './database';

/** Clé de la date du dernier téléchargement des cartes d'une extension, dans `meta`. */
export const cardsFetchedAtKey = (setCode: string) => `cards.${setCode}.fetchedAt`;

/** Adaptateur : réalise le port CardStore avec IndexedDB (Dexie). */
export class DexieCardStore implements CardStore {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async read(setCode: string): Promise<CachedCards | null> {
    return this.db.transaction('r', this.db.cards, this.db.meta, async () => {
      const meta = await this.db.meta.get(cardsFetchedAtKey(setCode));
      const fetchedAt = meta && new Date(meta.value);
      if (!fetchedAt || Number.isNaN(fetchedAt.getTime())) {
        return null;
      }
      return { cards: await this.db.cards.where('set').equals(setCode).toArray(), fetchedAt };
    });
  }

  async write(setCode: string, { cards, fetchedAt }: CachedCards): Promise<void> {
    // Tout ou rien : les cartes de l'extension et leur date changent ensemble.
    await this.db.transaction('rw', this.db.cards, this.db.meta, async () => {
      await this.db.cards.where('set').equals(setCode).delete();
      await this.db.cards.bulkPut(cards);
      await this.db.meta.put({ key: cardsFetchedAtKey(setCode), value: fetchedAt.toISOString() });
    });
  }
}
