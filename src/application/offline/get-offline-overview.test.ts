import { describe, expect, it } from 'vitest';
import { fakeDeviceStorage, MemoryOfflineSetStore } from '../../test/offline-fakes';
import { createGetOfflineOverview } from './get-offline-overview';

describe('getOfflineOverview', () => {
  it('liste les extensions, la plus récente d’abord, avec la place totale', async () => {
    const offlineSets = new MemoryOfflineSetStore();
    await offlineSets.save({
      set: 'old',
      downloadedAt: new Date('2026-12-01'),
      imageCount: 2,
      bytes: 10,
    });
    await offlineSets.save({
      set: 'new',
      downloadedAt: new Date('2026-12-10'),
      imageCount: 2,
      bytes: 32,
    });

    const overview = await createGetOfflineOverview({
      offlineSets,
      storage: fakeDeviceStorage(),
    })();

    expect(overview.sets.map((s) => s.set)).toEqual(['new', 'old']);
    expect(overview.totalBytes).toBe(42);
    expect(overview.storage).toEqual({ usage: 5_000_000, quota: 1_000_000_000 });
    expect(overview.persisted).toBe(true);
  });

  it('reste utilisable si le navigateur ne renseigne pas le stockage', async () => {
    const storage = fakeDeviceStorage({
      estimate: () => Promise.reject(new Error('non pris en charge')),
      isPersisted: () => Promise.reject(new Error('non pris en charge')),
    });

    const overview = await createGetOfflineOverview({
      offlineSets: new MemoryOfflineSetStore(),
      storage,
    })();

    expect(overview).toEqual({ sets: [], totalBytes: 0, storage: null, persisted: false });
  });
});
