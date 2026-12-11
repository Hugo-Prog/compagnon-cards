import { createStore } from 'zustand/vanilla';
import type { DeckUseCases } from '../../application/decks/decks';
import type { PoolEntry } from '../../domain/collection/pool';
import type { Deck } from '../../domain/deck/deck';

export interface DecksState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Tous les decks gardés, toutes extensions : quelques Ko, chargés une fois. */
  decks: Deck[];
  load: () => Promise<void>;
  create: (input: {
    set: string;
    name: string;
    poolIds: string[];
    cards: PoolEntry[];
  }) => Promise<Deck>;
  rename: (id: string, name: string) => Promise<void>;
  setCards: (id: string, cards: PoolEntry[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/** Store des decks gardés ; il reçoit les cas d'usage en paramètre. */
export function createDecksStore(decks: DeckUseCases) {
  return createStore<DecksState>()((set, get) => {
    const put = (deck: Deck) => {
      set((s) => ({
        decks: [...s.decks.filter((d) => d.id !== deck.id), deck].sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        ),
      }));
    };
    return {
      status: 'idle',
      decks: [],
      async load() {
        if (get().status === 'loading' || get().status === 'ready') return;
        set({ status: 'loading' });
        try {
          set({ status: 'ready', decks: await decks.list() });
        } catch {
          set({ status: 'error' });
        }
      },
      async create(input) {
        const deck = await decks.create(input);
        put(deck);
        return deck;
      },
      async rename(id, name) {
        put(await decks.rename(id, name));
      },
      async setCards(id, cards) {
        put(await decks.setCards(id, cards));
      },
      async remove(id) {
        await decks.remove(id);
        set((s) => ({ decks: s.decks.filter((d) => d.id !== id) }));
      },
    };
  });
}

export type DecksStore = ReturnType<typeof createDecksStore>;
