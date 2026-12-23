import type { Card } from '../../domain/cards/card';

/** Cartes d'une extension gardées en local, avec la date de leur téléchargement. */
export interface CachedCards {
  cards: Card[];
  fetchedAt: Date;
  /**
   * Codes des extensions bonus téléchargées avec elle. Absent pour un cache écrit
   * avant leur prise en charge (11 décembre 2026) : il sera alors renouvelé.
   */
  bonusSets?: string[] | undefined;
  /** Version du format des cartes (`CARDS_FORMAT`) ; absente avant la version 2. */
  format?: number | undefined;
}

/** Une extension dont les cartes sont gardées en local, et les extensions bonus venues avec. */
export interface CachedSet {
  setCode: string;
  bonusSets: string[];
}

/** Port : stockage local des cartes, par extension. */
export interface CardStore {
  read(setCode: string): Promise<CachedCards | null>;
  /** Les extensions dont les cartes sont gardées en local, sans lire leurs cartes. */
  list(): Promise<CachedSet[]>;
  /** Remplace toutes les cartes gardées pour cette extension (bonus comprises). */
  write(setCode: string, entry: CachedCards): Promise<void>;
  /** Toutes les cartes gardées, toutes extensions confondues. */
  readAll(): Promise<Card[]>;
}
