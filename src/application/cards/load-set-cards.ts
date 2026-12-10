import type { Card } from '../../domain/cards/card';
import type { CardCatalog } from '../ports/card-catalog';
import type { CardStore } from '../ports/card-store';
import type { Clock } from '../ports/clock';
import { cacheFirst, type DataSource } from '../shared/cache-first';

export interface LoadSetCardsResult {
  cards: Card[];
  fetchedAt: Date;
  source: DataSource;
}

export interface LoadSetCardsDependencies {
  catalog: CardCatalog;
  store: CardStore;
  clock: Clock;
  maxAgeMs?: number;
}

export type LoadSetCards = (setCode: string) => Promise<LoadSetCardsResult>;

/** Cas d'usage « charger les cartes d'une extension », en cache d'abord (7 jours). */
export function createLoadSetCards({
  catalog,
  store,
  clock,
  maxAgeMs,
}: LoadSetCardsDependencies): LoadSetCards {
  return async (setCode) => {
    const code = setCode.toLowerCase();
    const { data, fetchedAt, source } = await cacheFirst({
      read: async () => {
        const entry = await store.read(code);
        return entry && { data: entry.cards, fetchedAt: entry.fetchedAt };
      },
      write: ({ data, fetchedAt }) => store.write(code, { cards: data, fetchedAt }),
      fetch: () => catalog.fetchSetCards(code),
      clock,
      ...(maxAgeMs === undefined ? {} : { maxAgeMs }),
    });
    return { cards: data, fetchedAt, source };
  };
}
