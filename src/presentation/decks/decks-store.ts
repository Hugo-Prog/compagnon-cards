import { createStore } from 'zustand/vanilla';
import type { DeckUseCases } from '../../application/decks/decks';
import type { Card, Color } from '../../domain/cards/card';
import { replacedCardIds, type PoolEntry } from '../../domain/collection/pool';
import { withCurrentDeckIds, type Deck } from '../../domain/deck/deck';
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
  /**
   * À appeler avec chaque liste de cartes chargée : les decks qui tiennent l'identifiant d'une
   * anglaise que sa française remplace (`englishId`) prennent aussitôt l'identifiant
   * d'aujourd'hui, à l'écran puis sur l'appareil, comme les lots (`CollectionState`).
   */
  adoptCardIds: (cards: readonly Card[]) => void;
}

/** Store des decks gardés ; il reçoit les cas d'usage en paramètre. */
export function createDecksStore(decks: DeckUseCases) {
  return createStore<DecksState>()((set, get) => {
    /** Identifiants remplacés, appris des cartes chargées depuis l'ouverture de l'appli. */
    const replaced = new Map<string, string>();
    /** Le deck sous les identifiants d'aujourd'hui ; enregistré ainsi s'il en tenait d'anciens. */
    const current = (deck: Deck): Deck => {
      const next = withCurrentDeckIds(deck, replaced);
      if (next !== deck) void decks.adoptCardIds(deck.id, replaced).catch(() => undefined);
      return next;
    };
    const put = (stored: Deck) => {
      const deck = current(stored);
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
          set({ status: 'ready', decks: (await decks.list()).map(current) });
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
      adoptCardIds(cards) {
        let learned = false;
        for (const [former, id] of replacedCardIds(cards)) {
          if (replaced.get(former) === id) continue;
          replaced.set(former, id);
          learned = true;
        }
        if (!learned) return;
        const before = get().decks;
        const after = before.map(current);
        if (after.some((deck, i) => deck !== before[i])) set({ decks: after });
      },
    };
  });
}

export type DecksStore = ReturnType<typeof createDecksStore>;
