import type { DeckStore } from '../../application/ports/deck-store';
import { DECK_SCHEMA_VERSION, type Deck } from '../../domain/deck/deck';
import type { CompagnonDatabase, DeckRecord } from './database';

// Copie champ par champ : on ne range jamais rien d'autre qu'un identifiant et une quantité.
const copyCards = (cards: readonly { cardId: string; qty: number }[]) =>
  cards.map(({ cardId, qty }) => ({ cardId, qty }));

const toDeck = (r: DeckRecord): Deck => ({
  schemaVersion: DECK_SCHEMA_VERSION,
  id: r.id,
  name: r.name,
  set: r.set,
  poolIds: [...r.poolIds],
  createdAt: new Date(r.createdAt),
  updatedAt: new Date(r.updatedAt),
  cards: copyCards(r.cards),
  gathered: copyCards(r.gathered ?? []),
  gatheredBasics: [...(r.gatheredBasics ?? [])],
});

const toRecord = (d: Deck): DeckRecord => ({
  schemaVersion: d.schemaVersion,
  id: d.id,
  name: d.name,
  set: d.set,
  poolIds: [...d.poolIds],
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
  cards: copyCards(d.cards),
  gathered: copyCards(d.gathered),
  gatheredBasics: [...d.gatheredBasics],
});

/** Adaptateur : réalise le port DeckStore avec la table `decks`. */
export class DexieDeckStore implements DeckStore {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async list(setCode?: string): Promise<Deck[]> {
    const records =
      setCode === undefined
        ? await this.db.decks.toArray()
        : await this.db.decks.where('set').equals(setCode).toArray();
    return records.map(toDeck);
  }

  async get(id: string): Promise<Deck | null> {
    const record = await this.db.decks.get(id);
    return record ? toDeck(record) : null;
  }

  async save(deck: Deck): Promise<void> {
    await this.db.decks.put(toRecord(deck));
  }

  async remove(id: string): Promise<void> {
    await this.db.decks.delete(id);
  }
}
