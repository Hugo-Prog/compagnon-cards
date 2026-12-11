import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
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
});
