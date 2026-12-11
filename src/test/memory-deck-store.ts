import type { DeckStore } from '../application/ports/deck-store';
import type { Deck } from '../domain/deck/deck';

/** Stockage des decks en mémoire, pour les tests. */
export class MemoryDeckStore implements DeckStore {
  readonly decks = new Map<string, Deck>();

  list(setCode?: string): Promise<Deck[]> {
    return Promise.resolve(
      [...this.decks.values()].filter((d) => setCode === undefined || d.set === setCode),
    );
  }

  get(id: string): Promise<Deck | null> {
    return Promise.resolve(this.decks.get(id) ?? null);
  }

  save(deck: Deck): Promise<void> {
    this.decks.set(deck.id, deck);
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.decks.delete(id);
    return Promise.resolve();
  }
}
