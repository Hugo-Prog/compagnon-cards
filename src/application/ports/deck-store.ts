import type { Deck } from '../../domain/deck/deck';

/** Port : stockage local des decks gardés. */
export interface DeckStore {
  /** Decks d'une extension, ou tous si aucune extension n'est donnée. */
  list(setCode?: string): Promise<Deck[]>;
  get(id: string): Promise<Deck | null>;
  save(deck: Deck): Promise<void>;
  remove(id: string): Promise<void>;
}
