import type { ManaSymbol } from '../../domain/cards/mana-symbols';

/** Port : source distante des icônes de symboles de mana. */
export interface SymbolCatalog {
  fetchAll(): Promise<ManaSymbol[]>;
}
