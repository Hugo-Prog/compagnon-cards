import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { OFFLINE_IMAGE_FORMAT, needsRedownload } from '../../domain/offline/offline-set';
import { CompagnonDatabase } from './database';
import { DexieOfflineSetStore } from './dexie-offline-set-store';

let db: CompagnonDatabase;

afterEach(async () => {
  await db.delete();
});

describe('DexieOfflineSetStore', () => {
  it('enregistre, liste et retire les extensions gardées hors ligne', async () => {
    db = new CompagnonDatabase('test-offline-sets');
    const store = new DexieOfflineSetStore(db);
    const entry = {
      set: 'tst',
      downloadedAt: new Date('2026-12-11T10:00:00Z'),
      imageCount: 4,
      bytes: 400,
    };

    await store.save(entry);
    expect(await store.list()).toEqual([entry]);
    expect((await db.downloads.get('tst'))?.downloadedAt).toBe('2026-12-11T10:00:00.000Z');

    await store.remove('tst');
    expect(await store.list()).toEqual([]);
  });

  it('lit sans version une extension gardée par la 0.4.0-beta.1 : à retélécharger', async () => {
    db = new CompagnonDatabase('test-offline-sets-beta1');
    // Ligne telle que la 0.4.0-beta.1 l'a écrite : pas de version des adresses d'images.
    await db.downloads.put({
      set: 'tst',
      downloadedAt: '2026-12-11T10:00:00.000Z',
      imageCount: 600,
      bytes: 30_000_000,
    });

    const [entry] = await new DexieOfflineSetStore(db).list();

    expect(entry).toMatchObject({ set: 'tst', imageCount: 600, bytes: 30_000_000 });
    expect(entry?.imageFormat).toBeUndefined();
    expect(entry && needsRedownload(entry)).toBe(true);
  });

  it('garde la version des adresses d’images, et n’écrit jamais de version vide', async () => {
    db = new CompagnonDatabase('test-offline-sets-version');
    const store = new DexieOfflineSetStore(db);
    const entry = {
      set: 'tst',
      downloadedAt: new Date('2026-12-22T10:00:00Z'),
      imageCount: 4,
      bytes: 400,
    };

    await store.save({ ...entry, imageFormat: OFFLINE_IMAGE_FORMAT });
    expect(await store.list()).toEqual([{ ...entry, imageFormat: OFFLINE_IMAGE_FORMAT }]);
    expect((await store.list()).some(needsRedownload)).toBe(false);

    await store.save({ ...entry, imageFormat: undefined });
    expect(await db.downloads.get('tst')).not.toHaveProperty('imageFormat');
  });
});
