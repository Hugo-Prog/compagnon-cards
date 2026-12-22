import { describe, expect, it, vi } from 'vitest';
import { cacheFirst, DEFAULT_MAX_AGE_MS, isFresh, type Cached } from './cache-first';

const maintenant = new Date('2026-12-10T12:00:00Z');
const clock = { now: () => maintenant };
const ilYa = (ms: number) => new Date(maintenant.getTime() - ms);

describe('cacheFirst', () => {
  it('garde 7 jours par défaut', async () => {
    const result = await cacheFirst({
      read: () => Promise.resolve({ data: 'cache', fetchedAt: ilYa(DEFAULT_MAX_AGE_MS - 1) }),
      write: () => Promise.resolve(),
      fetch: () => Promise.resolve('réseau'),
      clock,
    });
    expect(result).toMatchObject({ data: 'cache', source: 'cache' });
  });

  it('se replie sur le cache périmé si le réseau échoue', async () => {
    const result = await cacheFirst({
      read: () => Promise.resolve({ data: 'vieux', fetchedAt: ilYa(DEFAULT_MAX_AGE_MS) }),
      write: () => Promise.resolve(),
      fetch: () => Promise.reject(new Error('hors ligne')),
      clock,
    });
    expect(result).toMatchObject({ data: 'vieux', source: 'stale-cache' });
  });

  it('fait remonter l’erreur sans cache, et tolère un cache en panne', async () => {
    const panne = () => Promise.reject(new Error('IndexedDB'));
    await expect(
      cacheFirst({
        read: panne,
        write: panne,
        fetch: () => Promise.reject(new Error('hors ligne')),
        clock,
      }),
    ).rejects.toThrow('hors ligne');
    await expect(
      cacheFirst({ read: panne, write: panne, fetch: () => Promise.resolve(1), clock }),
    ).resolves.toMatchObject({ data: 1, source: 'network' });
  });

  describe('avec `onStale` : le cache périmé montré en attendant', () => {
    const perime = { data: 'vieux', fetchedAt: ilYa(DEFAULT_MAX_AGE_MS) };

    it('remet le cache périmé avant le téléchargement, sans changer le résultat', async () => {
      const etapes: string[] = [];
      const ecrit: Cached<string>[] = [];
      const result = await cacheFirst({
        read: () => Promise.resolve(perime),
        write: (entry) => {
          ecrit.push(entry);
          return Promise.resolve();
        },
        fetch: () => {
          etapes.push('réseau');
          return Promise.resolve('frais');
        },
        clock,
        onStale: (cached) => {
          etapes.push(`périmé : ${cached.data}`);
          expect(cached).toEqual(perime);
        },
      });

      expect(etapes).toEqual(['périmé : vieux', 'réseau']);
      expect(result).toEqual({ data: 'frais', fetchedAt: maintenant, source: 'network' });
      expect(ecrit).toEqual([{ data: 'frais', fetchedAt: maintenant }]);
    });

    it('le remet aussi quand le réseau échoue ensuite : le résultat reste le cache périmé', async () => {
      const onStale = vi.fn();
      const result = await cacheFirst({
        read: () => Promise.resolve(perime),
        write: () => Promise.resolve(),
        fetch: () => Promise.reject(new Error('hors ligne')),
        clock,
        onStale,
      });

      expect(onStale).toHaveBeenCalledExactlyOnceWith(perime);
      expect(result).toEqual({ ...perime, source: 'stale-cache' });
    });

    it('ne dit rien d’un cache encore valide, ni sans cache', async () => {
      const onStale = vi.fn();
      const fetch = vi.fn(() => Promise.resolve('frais'));
      const valide = await cacheFirst({
        read: () => Promise.resolve({ data: 'cache', fetchedAt: ilYa(DEFAULT_MAX_AGE_MS - 1) }),
        write: () => Promise.resolve(),
        fetch,
        clock,
        onStale,
      });
      expect(valide.source).toBe('cache');
      expect(fetch).not.toHaveBeenCalled();

      const sansCache = await cacheFirst({
        read: () => Promise.resolve(null),
        write: () => Promise.resolve(),
        fetch,
        clock,
        onStale,
      });
      expect(sansCache.source).toBe('network');
      expect(onStale).not.toHaveBeenCalled();
    });
  });
});

describe('isFresh', () => {
  it('dit valides des données plus jeunes que la durée du cache (7 jours par défaut)', () => {
    expect(isFresh(ilYa(DEFAULT_MAX_AGE_MS - 1), maintenant)).toBe(true);
    expect(isFresh(ilYa(DEFAULT_MAX_AGE_MS), maintenant)).toBe(false);
    expect(isFresh(ilYa(2000), maintenant, 1000)).toBe(false);
    expect(isFresh(ilYa(500), maintenant, 1000)).toBe(true);
  });
});
