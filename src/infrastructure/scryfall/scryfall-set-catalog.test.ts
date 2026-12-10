import { describe, expect, it, vi } from 'vitest';
import { fakeList, fakeScryfallSet } from '../../test/scryfall-fakes';
import type { ScryfallClient } from './scryfall-client';
import { ScryfallError } from './scryfall-error';
import { ScryfallSetCatalog } from './scryfall-set-catalog';

/** Faux client qui renvoie les pages données, dans l'ordre. */
function fakeClient(...pages: unknown[]) {
  const getJson = vi.fn<(url: string) => Promise<unknown>>();
  for (const page of pages) getJson.mockResolvedValueOnce(page);
  return { client: { getJson } as unknown as ScryfallClient, getJson };
}

describe('ScryfallSetCatalog', () => {
  it('convertit les extensions Scryfall en SetInfo', async () => {
    const { client, getJson } = fakeClient(fakeList([fakeScryfallSet()]));

    const sets = await new ScryfallSetCatalog(client).fetchAll();

    expect(getJson).toHaveBeenCalledWith('/sets');
    expect(sets).toEqual([
      {
        code: 'tst',
        name: 'Extension de test',
        releasedAt: '2025-01-10',
        setType: 'expansion',
        cardCount: 250,
        iconSvgUri: 'https://svgs.example.test/sets/tst.svg',
        digital: false,
      },
    ]);
  });

  it('accepte une extension sans date de sortie', async () => {
    const sansDate = fakeScryfallSet({ released_at: undefined });
    const { client } = fakeClient(fakeList([sansDate]));
    const [set] = await new ScryfallSetCatalog(client).fetchAll();
    expect(set?.releasedAt).toBeNull();
  });

  it('suit la pagination', async () => {
    const suite = 'https://api.scryfall.com/sets?page=2';
    const { client, getJson } = fakeClient(
      fakeList([fakeScryfallSet({ code: 'un' })], suite),
      fakeList([fakeScryfallSet({ code: 'deux' })]),
    );

    const sets = await new ScryfallSetCatalog(client).fetchAll();

    expect(sets.map((s) => s.code)).toEqual(['un', 'deux']);
    expect(getJson).toHaveBeenLastCalledWith(suite);
  });

  it('refuse une réponse contraire au schéma, avec un message clair', async () => {
    const { client } = fakeClient(fakeList([fakeScryfallSet({ card_count: 'beaucoup' })]));
    const error = await new ScryfallSetCatalog(client).fetchAll().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ScryfallError);
    expect(error).toMatchObject({ kind: 'invalid-response' });
    expect((error as Error).message).toContain('card_count');
  });

  it('s’arrête sur une pagination sans fin', async () => {
    const boucle = fakeList([], 'https://api.scryfall.com/sets?page=2');
    const getJson = vi.fn(() => Promise.resolve(boucle));
    const catalog = new ScryfallSetCatalog({ getJson } as unknown as ScryfallClient);

    await expect(catalog.fetchAll()).rejects.toThrow('Trop de pages');
    expect(getJson).toHaveBeenCalledTimes(20);
  });
});
