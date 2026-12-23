import type { PoolEntry } from '../../domain/collection/pool';
import type { Color } from '../../domain/cards/card';
import { DECK_SCHEMA_VERSION, withCurrentDeckIds, type Deck } from '../../domain/deck/deck';
import { clampGathered, toggleCopy } from '../../domain/deck/gathering';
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
  /** Coche ou décoche l'exemplaire n° `copy` (à partir de 1) d'une carte mise de côté. */
  toggleGathered(id: string, cardId: string, copy: number): Promise<Deck>;
  /** Coche ou décoche les terrains de base d'une couleur. */
  setGatheredBasic(id: string, color: Color, done: boolean): Promise<Deck>;
  /** Décoche tout : on recommence à constituer le deck. */
  resetGathered(id: string): Promise<Deck>;
  /**
   * Range les cartes du deck sous leurs identifiants d'aujourd'hui (`replacedCardIds`), cartes
   * mises de côté comprises. Ce n'est pas une modification du joueur : la date du deck ne
   * change pas, et rien n'est écrit s'il ne tient aucun identifiant remplacé.
   */
  adoptCardIds(id: string, replaced: ReadonlyMap<string, string>): Promise<Deck>;
  remove(id: string): Promise<void>;
  /**
   * Remet un deck supprimé exactement comme il était (« Annuler » après la poubelle) : même
   * identifiant, mêmes dates, mêmes cartes, mêmes lots d'origine et mêmes cartes déjà mises de
   * côté.
   */
  restore(deck: Deck): Promise<Deck>;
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
  const update = (id: string, change: (deck: Deck) => Partial<Deck>): Promise<Deck> => {
    const run = async () => {
      const deck = await deps.store.get(id);
      if (!deck) throw new DeckNotFoundError(id);
      const next: Deck = { ...deck, ...change(deck), updatedAt: deps.clock.now() };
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
        gathered: [],
        gatheredBasics: [],
      };
      await deps.store.save(deck);
      return deck;
    },
    rename: (id, name) => update(id, () => ({ name: cleanName(name) })),
    // Après un échange, une carte sortie du deck n'est plus « mise de côté ».
    setCards: (id, cards) =>
      update(id, (deck) => ({
        cards: clean(cards),
        gathered: clampGathered(deck.gathered, clean(cards)),
      })),
    toggleGathered: (id, cardId, copy) =>
      update(id, (deck) => ({
        gathered: clampGathered(toggleCopy(deck.gathered, cardId, copy), deck.cards),
      })),
    setGatheredBasic: (id, color, done) =>
      update(id, (deck) => ({
        gatheredBasics: done
          ? [...deck.gatheredBasics.filter((c) => c !== color), color]
          : deck.gatheredBasics.filter((c) => c !== color),
      })),
    resetGathered: (id) => update(id, () => ({ gathered: [], gatheredBasics: [] })),
    // Dans la file du deck, comme toute modification.
    adoptCardIds: (id, replaced) =>
      enqueue(id, async () => {
        const deck = await deps.store.get(id);
        if (!deck) throw new DeckNotFoundError(id);
        const next = withCurrentDeckIds(deck, replaced);
        if (next !== deck) await deps.store.save(next);
        return next;
      }),
    remove: (id) => deps.store.remove(id),
    // Dans la file du deck : une modification encore en cours ne passe pas après la remise.
    restore: (deck) =>
      enqueue(deck.id, async () => {
        await deps.store.save(deck);
        return deck;
      }),
  };
}
