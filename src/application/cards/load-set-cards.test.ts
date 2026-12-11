import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { CachedCards, CardStore } from '../ports/card-store';
import { createLoadSetCards } from './load-set-cards';

const JOUR = 24 * 60 * 60 * 1000;
const maintenant = new Date('2026-12-10T12:00:00Z');
const clock = { now: () => maintenant };

function memoryStore(initial: Record<string, CachedCards> = {}): CardStore & {
  entries: Record<string, CachedCards>;
} {
  return {
    entries: { ...initial },
    read(code) {
      return Promise.resolve(this.entries[code] ?? null);
    },
    write(code, entry) {
      this.entries[code] = entry;
      return Promise.resolve();
    },
  };
}

describe('createLoadSetCards', () => {
  it('télécharge, met en minuscules le code et enregistre par extension', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard()]));
    const store = memoryStore();
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('TST');

    expect(fetchSetCards).toHaveBeenCalledWith('tst');
    expect(result).toMatchObject({ source: 'network', fetchedAt: maintenant });
    expect(store.entries.tst?.cards).toHaveLength(1);
  });

  it('sert le cache de moins de 7 jours sans appel réseau', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([]));
    const store = memoryStore({
      tst: {
        cards: [makeCard({ id: 'en-cache' })],
        fetchedAt: new Date(maintenant.getTime() - 6 * JOUR),
      },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(result.source).toBe('cache');
    expect(result.cards[0]?.id).toBe('en-cache');
    expect(fetchSetCards).not.toHaveBeenCalled();
  });

  it('respecte une durée de cache personnalisée', async () => {
    const store = memoryStore({
      tst: { cards: [], fetchedAt: new Date(maintenant.getTime() - 2 * JOUR) },
    });
    const catalog = { fetchSetCards: () => Promise.resolve([makeCard()]) };
    const result = await createLoadSetCards({ catalog, store, clock, maxAgeMs: JOUR })('tst');
    expect(result.source).toBe('network');
  });
});
