import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CompagnonDatabase } from './database';
import { DexieSymbolStore, SYMBOLS_FETCHED_AT_KEY } from './dexie-symbol-store';

describe('DexieSymbolStore', () => {
  it('enregistre puis relit les icônes', async () => {
    const db = new CompagnonDatabase('symboles');
    const store = new DexieSymbolStore(db);
    await expect(store.read()).resolves.toBeNull();

    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    const symbols = [{ code: 'R', svgUri: 'https://svgs.example.test/R.svg' }];
    await store.write({ symbols, fetchedAt });
    await expect(store.read()).resolves.toEqual({ symbols, fetchedAt });

    await db.meta.put({ key: SYMBOLS_FETCHED_AT_KEY, value: 'abîmé' });
    await expect(store.read()).resolves.toBeNull();
    await db.delete();
  });
});
