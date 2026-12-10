import { describe, expect, it, vi } from 'vitest';
import { makeSet } from '../../test/fixtures';
import type { Clock } from '../ports/clock';
import type { CachedSets, SetCache } from '../ports/set-cache';
import type { SetCatalog } from '../ports/set-catalog';
import { createLoadSets, SETS_MAX_AGE_MS } from './load-sets';

const JOUR = 24 * 60 * 60 * 1000;
const maintenant = new Date('2026-12-10T12:00:00Z');
const clock: Clock = { now: () => maintenant };

/** Cache en mémoire : une réalisation simple du port, pour les tests. */
function memoryCache(initial: CachedSets | null = null): SetCache & { entry: CachedSets | null } {
  return {
    entry: initial,
    read() {
      return Promise.resolve(this.entry);
    },
    write(entry) {
      this.entry = entry;
      return Promise.resolve();
    },
  };
}

function catalogReturning(sets = [makeSet({ code: 'net' })]): SetCatalog {
  return { fetchAll: () => Promise.resolve(sets) };
}

function failingCatalog(): SetCatalog {
  return { fetchAll: () => Promise.reject(new Error('réseau coupé')) };
}

const ilYa = (ms: number) => new Date(maintenant.getTime() - ms);

describe('createLoadSets', () => {
  it('fixe la durée du cache à 7 jours', () => {
    expect(SETS_MAX_AGE_MS).toBe(7 * JOUR);
  });

  it('sert le cache valide sans appel réseau', async () => {
    const cache = memoryCache({ sets: [makeSet({ code: 'cac' })], fetchedAt: ilYa(6 * JOUR) });
    const fetchAll = vi.fn(() => Promise.resolve([makeSet()]));
    const result = await createLoadSets({ catalog: { fetchAll }, cache, clock })();

    expect(result.source).toBe('cache');
    expect(result.sets[0]?.code).toBe('cac');
    expect(fetchAll).not.toHaveBeenCalled();
  });

  it('télécharge et enregistre quand il n’y a pas de cache', async () => {
    const cache = memoryCache();
    const result = await createLoadSets({ catalog: catalogReturning(), cache, clock })();

    expect(result).toMatchObject({ source: 'network', fetchedAt: maintenant });
    expect(cache.entry?.sets[0]?.code).toBe('net');
  });

  it('retélécharge un cache expiré', async () => {
    const cache = memoryCache({ sets: [makeSet({ code: 'cac' })], fetchedAt: ilYa(7 * JOUR) });
    const result = await createLoadSets({ catalog: catalogReturning(), cache, clock })();

    expect(result.source).toBe('network');
    expect(cache.entry?.fetchedAt).toEqual(maintenant);
  });

  it('se replie sur le cache périmé si le réseau échoue', async () => {
    const fetchedAt = ilYa(30 * JOUR);
    const cache = memoryCache({ sets: [makeSet({ code: 'cac' })], fetchedAt });
    const result = await createLoadSets({ catalog: failingCatalog(), cache, clock })();

    expect(result).toMatchObject({ source: 'stale-cache', fetchedAt });
  });

  it("fait remonter l'erreur sans cache ni réseau", async () => {
    const load = createLoadSets({ catalog: failingCatalog(), cache: memoryCache(), clock });
    await expect(load()).rejects.toThrow('réseau coupé');
  });

  it('continue si le cache est illisible ou impossible à écrire', async () => {
    const cache: SetCache = {
      read: () => Promise.reject(new Error('IndexedDB indisponible')),
      write: () => Promise.reject(new Error('quota dépassé')),
    };
    const result = await createLoadSets({ catalog: catalogReturning(), cache, clock })();
    expect(result.source).toBe('network');
  });

  it('accepte une durée de cache personnalisée', async () => {
    const cache = memoryCache({ sets: [], fetchedAt: ilYa(2 * JOUR) });
    const result = await createLoadSets({
      catalog: catalogReturning(),
      cache,
      clock,
      maxAgeMs: JOUR,
    })();
    expect(result.source).toBe('network');
  });
});
