import type { CachedCards, CachedSet, CardStore } from '../../application/ports/card-store';
import type { Card } from '../../domain/cards/card';
import type { CompagnonDatabase } from './database';

/** Clé de la date du dernier téléchargement des cartes d'une extension, dans `meta`. */
export const cardsFetchedAtKey = (setCode: string) => `cards.${setCode}.fetchedAt`;

/** Clé des codes des extensions bonus téléchargées avec une extension, dans `meta`. */
export const cardsBonusSetsKey = (setCode: string) => `cards.${setCode}.bonusSets`;

/** Clé de la version du format des cartes gardées pour une extension, dans `meta`. */
export const cardsFormatKey = (setCode: string) => `cards.${setCode}.format`;

/** Lit la liste enregistrée « abc,def » ; absente pour un cache plus ancien. */
function parseCodes(value: string | undefined): string[] | undefined {
  return value?.split(',').filter((code) => code !== '');
}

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
      const bonusSets = parseCodes((await this.db.meta.get(cardsBonusSetsKey(setCode)))?.value);
      // Les cartes bonus sont rangées sous leur propre code d'extension (« mar »…).
      const cards = await this.db.cards
        .where('set')
        .anyOf([setCode, ...(bonusSets ?? [])])
        .toArray();
      const format = Number((await this.db.meta.get(cardsFormatKey(setCode)))?.value);
      return { cards, fetchedAt, bonusSets, format: Number.isNaN(format) ? undefined : format };
    });
  }

  async list(): Promise<CachedSet[]> {
    // Une extension est gardée dès que la date de son téléchargement l'est (voir `write`) ; une
    // date abîmée ne compte pas, comme dans `read`.
    const dated = /^cards\.(.+)\.fetchedAt$/;
    const records = await this.db.meta.where('key').startsWith('cards.').toArray();
    const values = new Map(records.map((record) => [record.key, record.value]));
    return records.flatMap(({ key, value }) => {
      const setCode = dated.exec(key)?.[1];
      if (setCode === undefined || Number.isNaN(new Date(value).getTime())) return [];
      return [{ setCode, bonusSets: parseCodes(values.get(cardsBonusSetsKey(setCode))) ?? [] }];
    });
  }

  async readAll(): Promise<Card[]> {
    return this.db.cards.toArray();
  }

  async write(
    setCode: string,
    { cards, fetchedAt, bonusSets = [], format }: CachedCards,
  ): Promise<void> {
    // Tout ou rien : les cartes de l'extension et leur date changent ensemble.
    await this.db.transaction('rw', this.db.cards, this.db.meta, async () => {
      await this.db.cards.where('set').equals(setCode).delete();
      await this.db.cards.bulkPut(cards);
      await this.db.meta.put({ key: cardsFetchedAtKey(setCode), value: fetchedAt.toISOString() });
      await this.db.meta.put({ key: cardsBonusSetsKey(setCode), value: bonusSets.join(',') });
      if (format === undefined) await this.db.meta.delete(cardsFormatKey(setCode));
      else await this.db.meta.put({ key: cardsFormatKey(setCode), value: String(format) });
    });
  }
}
