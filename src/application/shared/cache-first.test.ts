import { describe, expect, it } from 'vitest';
import { cacheFirst, DEFAULT_MAX_AGE_MS } from './cache-first';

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
});
