import type { Card } from '../../domain/cards/card';

/** Cartes d'une extension gardées en local, avec la date de leur téléchargement. */
export interface CachedCards {
  cards: Card[];
  fetchedAt: Date;
}

/** Port : stockage local des cartes, par extension. */
export interface CardStore {
  read(setCode: string): Promise<CachedCards | null>;
  /** Remplace toutes les cartes gardées pour cette extension. */
  write(setCode: string, entry: CachedCards): Promise<void>;
}
