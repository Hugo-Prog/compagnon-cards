import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { CompagnonDatabase } from './database';
import { cardsFetchedAtKey, DexieCardStore } from './dexie-card-store';

let db: CompagnonDatabase;
let compteur = 0;

function newStore() {
  db = new CompagnonDatabase(`cartes-${String(++compteur)}`);
  return new DexieCardStore(db);
}

afterEach(async () => {
  await db.delete();
});

describe('DexieCardStore', () => {
  it('renvoie null pour une extension jamais téléchargée', async () => {
    await expect(newStore().read('tst')).resolves.toBeNull();
  });

  it('relit les cartes d’une extension et leur date, sans celles des autres', async () => {
    const store = newStore();
    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    await store.write('aaa', { cards: [makeCard({ id: 'a1', set: 'aaa' })], fetchedAt });
    await store.write('bbb', { cards: [makeCard({ id: 'b1', set: 'bbb' })], fetchedAt });

    const relu = await store.read('aaa');
    expect(relu?.fetchedAt).toEqual(fetchedAt);
    expect(relu?.cards.map((c) => c.id)).toEqual(['a1']);
  });

  it('remplace les cartes de l’extension sans toucher aux autres', async () => {
    const store = newStore();
    const date = new Date();
    await store.write('aaa', { cards: [makeCard({ id: 'vieille', set: 'aaa' })], fetchedAt: date });
    await store.write('bbb', { cards: [makeCard({ id: 'b1', set: 'bbb' })], fetchedAt: date });
    await store.write('aaa', { cards: [makeCard({ id: 'neuve', set: 'aaa' })], fetchedAt: date });

    expect((await store.read('aaa'))?.cards.map((c) => c.id)).toEqual(['neuve']);
    expect((await store.read('bbb'))?.cards.map((c) => c.id)).toEqual(['b1']);
  });

  it('ignore une date corrompue', async () => {
    const store = newStore();
    await db.meta.put({ key: cardsFetchedAtKey('tst'), value: 'n’importe quoi' });
    await expect(store.read('tst')).resolves.toBeNull();
  });
});
