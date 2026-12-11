import type { PoolEntry } from '../../domain/collection/pool';
import { DECK_SCHEMA_VERSION, type Deck } from '../../domain/deck/deck';
import type { Clock } from '../ports/clock';
import { createKeyedQueue } from '../shared/keyed-queue';
import type { DeckStore } from '../ports/deck-store';
import type { IdGenerator } from '../ports/id-generator';

/** Le deck demandé n'existe plus (supprimé dans un autre onglet, par exemple). */
export class DeckNotFoundError extends Error {
  constructor(id: string) {
    super(`Deck introuvable : ${id}`);
    this.name = 'DeckNotFoundError';
  }
}

export interface DeckUseCases {
  /** Decks d'une extension (ou tous), le plus récent d'abord. */
  list(setCode?: string): Promise<Deck[]>;
  /** Garde un deck (une proposition, modifiée ou non). */
  create(input: {
    set: string;
    name: string;
    poolIds: string[];
    cards: PoolEntry[];
  }): Promise<Deck>;
  rename(id: string, name: string): Promise<Deck>;
  /** Remplace les cartes du deck (après un échange avec la réserve). */
  setCards(id: string, cards: PoolEntry[]): Promise<Deck>;
  remove(id: string): Promise<void>;
}

/** Ne garde que les identifiants et des quantités entières positives. */
const clean = (cards: readonly PoolEntry[]): PoolEntry[] =>
  cards.map(({ cardId, qty }) => ({ cardId, qty: Math.floor(qty) })).filter((e) => e.qty > 0);

/** Cas d'usage des decks gardés. */
export function createDeckUseCases(deps: {
  store: DeckStore;
  clock: Clock;
  ids: IdGenerator;
}): DeckUseCases {
  const cleanName = (name: string) => name.trim() || 'Deck sans nom';
  // Les modifications d'un même deck passent l'une après l'autre (échanges rapprochés).
  const enqueue = createKeyedQueue();
  const update = (id: string, change: Partial<Deck>): Promise<Deck> => {
    const run = async () => {
      const deck = await deps.store.get(id);
      if (!deck) throw new DeckNotFoundError(id);
      const next: Deck = { ...deck, ...change, updatedAt: deps.clock.now() };
      await deps.store.save(next);
      return next;
    };
    return enqueue(id, run);
  };

  return {
    async list(setCode) {
      const decks = await deps.store.list(setCode?.toLowerCase());
      return decks.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async create({ set, name, poolIds, cards }) {
      const now = deps.clock.now();
      const deck: Deck = {
        schemaVersion: DECK_SCHEMA_VERSION,
        id: deps.ids.next(),
        name: cleanName(name),
        set: set.toLowerCase(),
        poolIds: [...poolIds],
        createdAt: now,
        updatedAt: now,
        cards: clean(cards),
      };
      await deps.store.save(deck);
      return deck;
    },
    rename: (id, name) => update(id, { name: cleanName(name) }),
    setCards: (id, cards) => update(id, { cards: clean(cards) }),
    remove: (id) => deps.store.remove(id),
  };
}
