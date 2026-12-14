import type { CardCatalog } from '../../application/ports/card-catalog';
import type { Card } from '../../domain/cards/card';
import { pickLocalized, toCard } from './mappers';
import type { ScryfallClient } from './scryfall-client';
import { scryfallCardPageSchema, scryfallCardSchema, type ScryfallCard } from './schemas';
import { ScryfallError } from './scryfall-error';

/** Garde-fou contre une pagination sans fin (175 cartes par page). */
const MAX_PAGES = 30;

/**
 * Adaptateur : réalise le port CardCatalog avec la recherche de Scryfall.
 * Deux recherches par extension : les impressions anglaises, puis les françaises.
 * Les extensions bonus sont cherchées en même temps : « (set:spm or set:mar) ».
 */
export class ScryfallCardCatalog implements CardCatalog {
  private readonly client: ScryfallClient;

  constructor(client: ScryfallClient) {
    this.client = client;
  }

  async fetchSetCards(setCode: string, bonusSetCodes: readonly string[] = []): Promise<Card[]> {
    const codes = [setCode, ...bonusSetCodes];
    const sets =
      codes.length === 1 ? `set:${setCode}` : `(${codes.map((c) => `set:${c}`).join(' or ')})`;
    const english = await this.search(`${sets} lang:en game:paper`);
    const french = await this.search(`${sets} lang:fr game:paper`);

    // Deux extensions peuvent avoir le même numéro : la clé est « extension/numéro ».
    const keyOf = (card: ScryfallCard) => `${card.set}/${card.collector_number}`;
    const frenchByKey = new Map(french.map((card) => [keyOf(card), card]));
    const englishByKey = new Map(english.map((card) => [keyOf(card), card]));
    const keys = new Set([...english, ...french].map(keyOf));
    const rank = (key: string) => codes.indexOf(key.split('/')[0] ?? '');

    // L'extension demandée d'abord, puis ses bonus, chacune dans l'ordre de Scryfall.
    return [...keys]
      .sort((a, b) => rank(a) - rank(b))
      .flatMap((key) => {
        const chosen = pickLocalized(englishByKey.get(key), frenchByKey.get(key));
        return chosen ? [toCard(chosen)] : [];
      });
  }

  /** Toutes les pages d'une recherche ; une recherche sans résultat renvoie une liste vide. */
  private async search(query: string): Promise<ScryfallCard[]> {
    const params = new URLSearchParams({
      q: query,
      unique: 'prints',
      order: 'set',
      include_extras: 'false',
    });
    const cards: ScryfallCard[] = [];
    let next: string | undefined = `/cards/search?${params.toString()}`;

    for (let page = 0; next !== undefined; page++) {
      if (page >= MAX_PAGES) {
        throw new ScryfallError('invalid-response', 'Trop de pages dans la recherche de cartes');
      }
      const json = await this.getJsonOrEmpty(next);
      if (json === null) return cards;

      const parsed = scryfallCardPageSchema.safeParse(json);
      if (!parsed.success) {
        throw new ScryfallError('invalid-response', 'Page de recherche de cartes invalide');
      }
      for (const item of parsed.data.data) {
        const card = scryfallCardSchema.safeParse(item);
        // Une carte inattendue est ignorée plutôt que de bloquer toute l'extension.
        if (card.success) cards.push(card.data);
      }
      next = parsed.data.has_more ? parsed.data.next_page : undefined;
    }
    return cards;
  }

  /** Scryfall répond 404 à une recherche sans résultat : ce n'est pas une erreur ici. */
  private async getJsonOrEmpty(url: string): Promise<unknown> {
    try {
      return await this.client.getJson(url);
    } catch (error) {
      if (error instanceof ScryfallError && error.status === 404) return null;
      throw error;
    }
  }
}
