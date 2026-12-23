import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { MemoryImageCache, MemoryOfflineSetStore } from '../../test/offline-fakes';
import type { CardStore } from '../ports/card-store';
import { createRemoveOfflineSet } from './remove-offline-set';

const NOW = new Date('2026-12-11T10:00:00Z');

describe('removeOfflineSet', () => {
  it('supprime les images de l’extension et son entrée, sans toucher aux autres', async () => {
    const images = new MemoryImageCache();
    const kept = makeCard();
    const other = 'https://images.test/autre.jpg';
    for (const url of [kept.images?.small, kept.images?.normal, other]) {
      if (url) images.stored.set(url, { bytes: 1 });
    }
    const offlineSets = new MemoryOfflineSetStore();
    await offlineSets.save({ set: 'tst', downloadedAt: NOW, imageCount: 2, bytes: 2 });
    const cardStore: CardStore = {
      read: (code) => Promise.resolve(code === 'tst' ? { cards: [kept], fetchedAt: NOW } : null),
      list: () => Promise.resolve([]),
      write: () => Promise.resolve(),
      readAll: () => Promise.resolve([kept]),
    };

    await createRemoveOfflineSet({ cardStore, images, offlineSets })('TST');

    expect([...images.stored.keys()]).toEqual([other]);
    expect(offlineSets.entries.size).toBe(0);
  });

  it('retire l’entrée même si les cartes ne sont plus en cache', async () => {
    const offlineSets = new MemoryOfflineSetStore();
    await offlineSets.save({ set: 'tst', downloadedAt: NOW, imageCount: 2, bytes: 2 });
    const cardStore: CardStore = {
      read: () => Promise.resolve(null),
      list: () => Promise.resolve([]),
      write: () => Promise.resolve(),
      readAll: () => Promise.resolve([]),
    };

    await createRemoveOfflineSet({ cardStore, images: new MemoryImageCache(), offlineSets })('tst');

    expect(offlineSets.entries.size).toBe(0);
  });

  it('supprime aussi les images d’un ancien format que les cartes ne désignent plus', async () => {
    // Cartes déjà rechargées en WebP ; les images JPEG d'avant sont restées dans le cache.
    const images = new MemoryImageCache();
    const kept = makeCard();
    const anciennes = ['https://example.test/small/1.jpg', 'https://example.test/normal/1.jpg'];
    for (const url of [kept.images?.small, kept.images?.normal, ...anciennes]) {
      if (url) images.stored.set(url, { bytes: 1 });
    }
    const offlineSets = new MemoryOfflineSetStore();
    await offlineSets.save({ set: 'tst', downloadedAt: NOW, imageCount: 2, bytes: 2 });
    const cardStore: CardStore = {
      read: () => Promise.resolve({ cards: [kept], fetchedAt: NOW }),
      write: () => Promise.resolve(),
      list: () => Promise.resolve([]),
      readAll: () => Promise.resolve([kept]),
    };
    // Le balayage est appelé une fois l'extension retirée ; ici, il vide les images restantes.
    const removeUnusedImages = vi.fn(async () => {
      expect(offlineSets.entries.size).toBe(0);
      await images.remove(anciennes);
    });

    await createRemoveOfflineSet({ cardStore, images, offlineSets, removeUnusedImages })('tst');

    expect(removeUnusedImages).toHaveBeenCalledOnce();
    expect([...images.stored.keys()]).toEqual([]);
  });

  it('un balayage en échec n’empêche pas de retirer l’extension', async () => {
    const offlineSets = new MemoryOfflineSetStore();
    await offlineSets.save({ set: 'tst', downloadedAt: NOW, imageCount: 2, bytes: 2 });
    const cardStore: CardStore = {
      read: () => Promise.resolve(null),
      write: () => Promise.resolve(),
      list: () => Promise.resolve([]),
      readAll: () => Promise.resolve([]),
    };

    await createRemoveOfflineSet({
      cardStore,
      images: new MemoryImageCache(),
      offlineSets,
      removeUnusedImages: () => Promise.reject(new Error('Cache Storage indisponible')),
    })('tst');

    expect(offlineSets.entries.size).toBe(0);
  });
});
