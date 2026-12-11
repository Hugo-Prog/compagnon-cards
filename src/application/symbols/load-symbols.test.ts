import { describe, expect, it } from 'vitest';
import type { CachedSymbols } from '../ports/symbol-store';
import { createLoadSymbols } from './load-symbols';

describe('createLoadSymbols', () => {
  it('télécharge puis enregistre les icônes', async () => {
    let saved: CachedSymbols | null = null;
    const symbols = [{ code: 'R', svgUri: 'https://svgs.example.test/R.svg' }];
    const load = createLoadSymbols({
      catalog: { fetchAll: () => Promise.resolve(symbols) },
      store: {
        read: () => Promise.resolve(null),
        write: (entry) => {
          saved = entry;
          return Promise.resolve();
        },
      },
      clock: { now: () => new Date('2026-12-10T12:00:00Z') },
    });

    await expect(load()).resolves.toEqual(symbols);
    expect(saved).toMatchObject({ symbols });
  });
});
