import { describe, expect, it } from 'vitest';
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
    };

    await createRemoveOfflineSet({ cardStore, images: new MemoryImageCache(), offlineSets })('tst');

    expect(offlineSets.entries.size).toBe(0);
  });
});
