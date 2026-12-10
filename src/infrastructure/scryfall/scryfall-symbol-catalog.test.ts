import { describe, expect, it, vi } from 'vitest';
import { fakeList } from '../../test/scryfall-fakes';
import type { ScryfallClient } from './scryfall-client';
import { ScryfallSymbolCatalog } from './scryfall-symbol-catalog';

const catalogue = (answer: unknown) => {
  const getJson = vi.fn(() => Promise.resolve(answer));
  return { catalog: new ScryfallSymbolCatalog({ getJson } as unknown as ScryfallClient), getJson };
};

describe('ScryfallSymbolCatalog', () => {
  it('lit /symbology et retire les accolades', async () => {
    const { catalog, getJson } = catalogue(
      fakeList([
        { object: 'card_symbol', symbol: '{W/U}', svg_uri: 'https://svgs.example.test/WU.svg' },
        { object: 'card_symbol', symbol: '{T}', svg_uri: 'https://svgs.example.test/T.svg' },
        { object: 'card_symbol', symbol: '{HALF}', svg_uri: null },
      ]),
    );
    await expect(catalog.fetchAll()).resolves.toEqual([
      { code: 'W/U', svgUri: 'https://svgs.example.test/WU.svg' },
      { code: 'T', svgUri: 'https://svgs.example.test/T.svg' },
    ]);
    expect(getJson).toHaveBeenCalledWith('/symbology');
  });

  it('refuse une réponse invalide', async () => {
    await expect(catalogue({ object: 'nope' }).catalog.fetchAll()).rejects.toMatchObject({
      kind: 'invalid-response',
    });
  });
});
