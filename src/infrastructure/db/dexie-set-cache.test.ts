import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { CompagnonDatabase } from './database';
import { DexieSetCache, SETS_FETCHED_AT_KEY } from './dexie-set-cache';

let db: CompagnonDatabase;
let compteur = 0;

/** Une base neuve par test (IndexedDB simulée en mémoire par fake-indexeddb). */
function newCache() {
  db = new CompagnonDatabase(`test-${String(++compteur)}`);
  return new DexieSetCache(db);
}

afterEach(async () => {
  await db.delete();
});

describe('DexieSetCache', () => {
  it('renvoie null quand rien n’a été enregistré', async () => {
    await expect(newCache().read()).resolves.toBeNull();
  });

  it('relit la liste et sa date', async () => {
    const cache = newCache();
    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    const sets = [makeSet({ code: 'aaa' }), makeSet({ code: 'bbb', releasedAt: null })];

    await cache.write({ sets, fetchedAt });
    const relu = await cache.read();

    expect(relu?.fetchedAt).toEqual(fetchedAt);
    expect(relu?.sets).toEqual(expect.arrayContaining(sets));
    expect(relu?.sets).toHaveLength(2);
  });

  it('remplace entièrement l’ancienne liste', async () => {
    const cache = newCache();
    await cache.write({ sets: [makeSet({ code: 'old' })], fetchedAt: new Date() });
    await cache.write({ sets: [makeSet({ code: 'new' })], fetchedAt: new Date() });

    const relu = await cache.read();
    expect(relu?.sets.map((s) => s.code)).toEqual(['new']);
  });

  it('ignore une date corrompue', async () => {
    const cache = newCache();
    await db.meta.put({ key: SETS_FETCHED_AT_KEY, value: 'pas une date' });
    await expect(cache.read()).resolves.toBeNull();
  });

  it('ouvre la base en version 1 avec les tables attendues', async () => {
    newCache();
    await db.open();
    expect(db.verno).toBe(1);
    expect(db.tables.map((t) => t.name).sort()).toEqual(['meta', 'sets']);
  });
});
