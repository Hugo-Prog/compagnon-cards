import type { ManaSymbol } from '../../domain/cards/mana-symbols';

export interface CachedSymbols {
  symbols: ManaSymbol[];
  fetchedAt: Date;
}

/** Port : stockage local des icônes de symboles. */
export interface SymbolStore {
  read(): Promise<CachedSymbols | null>;
  write(entry: CachedSymbols): Promise<void>;
}
