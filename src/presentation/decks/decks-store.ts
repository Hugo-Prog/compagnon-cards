import { createStore } from 'zustand/vanilla';
import type { DeckUseCases } from '../../application/decks/decks';
import type { Color } from '../../domain/cards/card';
import type { PoolEntry } from '../../domain/collection/pool';
import type { Deck } from '../../domain/deck/deck';
import { clampGathered, toggleCopy } from '../../domain/deck/gathering';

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
  toggleGathered: (id: string, cardId: string, copy: number) => Promise<void>;
  setGatheredBasic: (id: string, color: Color, done: boolean) => Promise<void>;
  resetGathered: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Remet un deck supprimé tel qu'il était (« Annuler »). */
  restore: (deck: Deck) => Promise<void>;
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
      // Cocher une case doit répondre tout de suite, sous le pouce : on montre le résultat
      // attendu, puis on le remplace par celui de l'enregistrement.
      async toggleGathered(id, cardId, copy) {
        const deck = get().decks.find((d) => d.id === id);
        if (deck) {
          put({
            ...deck,
            gathered: clampGathered(toggleCopy(deck.gathered, cardId, copy), deck.cards),
          });
        }
        put(await decks.toggleGathered(id, cardId, copy));
      },
      async setGatheredBasic(id, color, done) {
        const deck = get().decks.find((d) => d.id === id);
        if (deck) {
          const others = deck.gatheredBasics.filter((c) => c !== color);
          put({ ...deck, gatheredBasics: done ? [...others, color] : others });
        }
        put(await decks.setGatheredBasic(id, color, done));
      },
      async resetGathered(id) {
        put(await decks.resetGathered(id));
      },
      async remove(id) {
        await decks.remove(id);
        set((s) => ({ decks: s.decks.filter((d) => d.id !== id) }));
      },
      async restore(deck) {
        put(await decks.restore(deck));
      },
    };
  });
}

export type DecksStore = ReturnType<typeof createDecksStore>;
