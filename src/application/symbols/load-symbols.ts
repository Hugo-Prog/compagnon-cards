import type { ManaSymbol } from '../../domain/cards/mana-symbols';
import type { Clock } from '../ports/clock';
import type { SymbolCatalog } from '../ports/symbol-catalog';
import type { SymbolStore } from '../ports/symbol-store';
import { cacheFirst } from '../shared/cache-first';

export type LoadSymbols = () => Promise<ManaSymbol[]>;

/** Cas d'usage « charger les icônes des symboles de mana », en cache d'abord (7 jours). */
export function createLoadSymbols(deps: {
  catalog: SymbolCatalog;
  store: SymbolStore;
  clock: Clock;
}): LoadSymbols {
  return async () => {
    const { data } = await cacheFirst({
      read: async () => {
        const entry = await deps.store.read();
        return entry && { data: entry.symbols, fetchedAt: entry.fetchedAt };
      },
      write: ({ data, fetchedAt }) => deps.store.write({ symbols: data, fetchedAt }),
      fetch: () => deps.catalog.fetchAll(),
      clock: deps.clock,
    });
    return data;
  };
}
