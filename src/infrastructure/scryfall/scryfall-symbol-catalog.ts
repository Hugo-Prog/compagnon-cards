import type { SymbolCatalog } from '../../application/ports/symbol-catalog';
import type { ManaSymbol } from '../../domain/cards/mana-symbols';
import type { ScryfallClient } from './scryfall-client';
import { scryfallSymbolListSchema } from './schemas';
import { ScryfallError } from './scryfall-error';

/** Adaptateur : réalise le port SymbolCatalog avec `GET /symbology`. */
export class ScryfallSymbolCatalog implements SymbolCatalog {
  private readonly client: ScryfallClient;

  constructor(client: ScryfallClient) {
    this.client = client;
  }

  async fetchAll(): Promise<ManaSymbol[]> {
    const parsed = scryfallSymbolListSchema.safeParse(await this.client.getJson('/symbology'));
    if (!parsed.success) {
      throw new ScryfallError('invalid-response', 'Liste des symboles invalide');
    }
    return parsed.data.data.flatMap((s) =>
      // « {W/U} » devient « W/U » ; un symbole sans icône est ignoré.
      s.svg_uri ? [{ code: s.symbol.replace(/^\{|\}$/g, ''), svgUri: s.svg_uri }] : [],
    );
  }
}
