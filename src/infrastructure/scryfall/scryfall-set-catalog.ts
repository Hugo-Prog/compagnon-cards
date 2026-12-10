import { z } from 'zod';
import type { SetCatalog } from '../../application/ports/set-catalog';
import type { SetInfo } from '../../domain/sets/set-info';
import { toSetInfo } from './mappers';
import type { ScryfallClient } from './scryfall-client';
import { scryfallSetListSchema } from './schemas';
import { ScryfallError } from './scryfall-error';

/** Garde-fou contre une pagination sans fin. */
const MAX_PAGES = 20;

/** Adaptateur : réalise le port SetCatalog avec l'API Scryfall (`GET /sets`). */
export class ScryfallSetCatalog implements SetCatalog {
  private readonly client: ScryfallClient;

  constructor(client: ScryfallClient) {
    this.client = client;
  }

  async fetchAll(): Promise<SetInfo[]> {
    const sets: SetInfo[] = [];
    let next: string | undefined = '/sets';

    for (let page = 0; next !== undefined; page++) {
      if (page >= MAX_PAGES) {
        throw new ScryfallError('invalid-response', 'Trop de pages dans la liste des extensions');
      }
      const parsed = scryfallSetListSchema.safeParse(await this.client.getJson(next));
      if (!parsed.success) {
        throw new ScryfallError(
          'invalid-response',
          `Liste des extensions invalide :\n${z.prettifyError(parsed.error)}`,
        );
      }
      sets.push(...parsed.data.data.map(toSetInfo));
      next = parsed.data.has_more ? parsed.data.next_page : undefined;
    }
    return sets;
  }
}
