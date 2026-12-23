import { describe, expect, it, vi } from 'vitest';
import { RequestQueue } from '../scryfall/request-queue';
import { CacheStorageImageCache, OFFLINE_IMAGE_CACHE } from './cache-storage-image-cache';

/** Cache Storage en mémoire : juste ce qu'utilise l'adaptateur. */
function memoryCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const caches = {
    open: (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return Promise.resolve({
        match: (url: string) => Promise.resolve(store.get(url)),
        put: (url: string, response: Response) => {
          store.set(url, response);
          return Promise.resolve();
        },
        delete: (url: string) => Promise.resolve(store.delete(url)),
        keys: () => Promise.resolve([...store.keys()].map((url) => new Request(url))),
      });
    },
  };
  return { caches: caches as unknown as CacheStorage, stores };
}

const IMAGE = 'https://cards.scryfall.io/thumb/front/fictive.webp';

/** File sans attente : les tests ne mesurent pas le débit ici (voir request-queue.test.ts). */
const instantQueue = () => new RequestQueue(0, { now: () => 0, sleep: () => Promise.resolve() });

const opaque = () => Object.defineProperty(new Response(null), 'type', { value: 'opaque' });

describe('CacheStorageImageCache', () => {
  it('télécharge une image en CORS, la garde et mesure sa taille', async () => {
    const { caches, stores } = memoryCaches();
    const fetch = vi.fn(() => Promise.resolve(new Response('12345')));
    const cache = new CacheStorageImageCache({ caches, fetch, queue: instantQueue() });

    expect(await cache.find(IMAGE)).toBeNull();
    expect(await cache.save(IMAGE)).toEqual({ bytes: 5 });
    expect(fetch).toHaveBeenCalledWith(IMAGE, { mode: 'cors', credentials: 'omit' });
    expect(stores.get(OFFLINE_IMAGE_CACHE)?.has(IMAGE)).toBe(true);
    expect(await cache.find(IMAGE)).toEqual({ bytes: 5 });
  });

  it('se replie en no-cors si le serveur refuse le CORS ; la taille est alors inconnue', async () => {
    const { caches } = memoryCaches();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError('CORS'))
      .mockResolvedValueOnce(opaque());
    const cache = new CacheStorageImageCache({ caches, fetch, queue: instantQueue() });

    expect(await cache.save(IMAGE)).toEqual({ bytes: null });
    expect(fetch).toHaveBeenLastCalledWith(IMAGE, { mode: 'no-cors', credentials: 'omit' });
    expect(await cache.find(IMAGE)).toEqual({ bytes: null });
  });

  it('refuse une image en erreur HTTP, sans la garder', async () => {
    const { caches, stores } = memoryCaches();
    const fetch = () => Promise.resolve(new Response('absent', { status: 404 }));
    const cache = new CacheStorageImageCache({ caches, fetch, queue: instantQueue() });

    await expect(cache.save(IMAGE)).rejects.toThrow('HTTP 404');
    expect(stores.get(OFFLINE_IMAGE_CACHE)?.size ?? 0).toBe(0);
  });

  it('refuse une adresse qui n’est pas une image de Scryfall', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const cache = new CacheStorageImageCache({ caches: memoryCaches().caches, fetch });

    await expect(cache.save('https://exemple.test/image.webp')).rejects.toThrow('refusée');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('accepte les icônes de svgs.scryfall.io', async () => {
    const fetch = () => Promise.resolve(new Response('<svg/>'));
    const cache = new CacheStorageImageCache({
      caches: memoryCaches().caches,
      fetch,
      queue: instantQueue(),
    });

    await expect(cache.save('https://svgs.scryfall.io/card-symbols/R.svg')).resolves.toEqual({
      bytes: 6,
    });
  });

  it('accepte les dos de cartes de backs.scryfall.io', async () => {
    const fetch = () => Promise.resolve(new Response('dos'));
    const cache = new CacheStorageImageCache({
      caches: memoryCaches().caches,
      fetch,
      queue: instantQueue(),
    });

    await expect(
      cache.save('https://backs.scryfall.io/large/a/b/abcdef01-2345-4678-9abc-def012345678.jpg'),
    ).resolves.toEqual({ bytes: 3 });
  });

  it('passe par la file d’attente : 100 ms au moins entre deux téléchargements', async () => {
    let now = 0;
    const sleeps: number[] = [];
    const queue = new RequestQueue(100, {
      now: () => now,
      sleep: (ms) => {
        sleeps.push(ms);
        now += ms;
        return Promise.resolve();
      },
    });
    const fetch = () => Promise.resolve(new Response('x'));
    const cache = new CacheStorageImageCache({ caches: memoryCaches().caches, fetch, queue });

    await cache.save(IMAGE);
    await cache.save(`${IMAGE}?2`);

    expect(sleeps).toEqual([100]);
  });

  it('liste les adresses des images gardées, sous la forme où le cache les range', async () => {
    const { caches } = memoryCaches();
    const fetch = vi.fn(() => Promise.resolve(new Response('12345')));
    const cache = new CacheStorageImageCache({ caches, fetch, queue: instantQueue() });
    const icone = 'https://svgs.scryfall.io/card-symbols/fictive.svg';

    expect(await cache.keys()).toEqual([]);
    await cache.save(IMAGE);
    await cache.save(icone);

    expect(await cache.keys()).toEqual([IMAGE, icone]);
    // Lister n'appelle pas le réseau.
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('supprime les images demandées', async () => {
    const { caches, stores } = memoryCaches();
    const fetch = () => Promise.resolve(new Response('x'));
    const cache = new CacheStorageImageCache({ caches, fetch, queue: instantQueue() });
    await cache.save(IMAGE);
    await cache.save(`${IMAGE}?2`);

    await cache.remove([IMAGE]);

    expect([...(stores.get(OFFLINE_IMAGE_CACHE)?.keys() ?? [])]).toEqual([`${IMAGE}?2`]);
  });
});
