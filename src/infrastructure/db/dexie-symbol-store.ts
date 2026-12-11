import type { CachedSymbols, SymbolStore } from '../../application/ports/symbol-store';
import type { CompagnonDatabase } from './database';

export const SYMBOLS_FETCHED_AT_KEY = 'symbols.fetchedAt';

/** Adaptateur : réalise le port SymbolStore avec IndexedDB (Dexie). */
export class DexieSymbolStore implements SymbolStore {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async read(): Promise<CachedSymbols | null> {
    return this.db.transaction('r', this.db.symbols, this.db.meta, async () => {
      const meta = await this.db.meta.get(SYMBOLS_FETCHED_AT_KEY);
      const fetchedAt = meta && new Date(meta.value);
      if (!fetchedAt || Number.isNaN(fetchedAt.getTime())) return null;
      const rows = await this.db.symbols.toArray();
      return { symbols: rows.map((r) => ({ code: r.symbol, svgUri: r.svgUri })), fetchedAt };
    });
  }

  async write({ symbols, fetchedAt }: CachedSymbols): Promise<void> {
    await this.db.transaction('rw', this.db.symbols, this.db.meta, async () => {
      await this.db.symbols.clear();
      await this.db.symbols.bulkPut(symbols.map((s) => ({ symbol: s.code, svgUri: s.svgUri })));
      await this.db.meta.put({ key: SYMBOLS_FETCHED_AT_KEY, value: fetchedAt.toISOString() });
    });
  }
}
