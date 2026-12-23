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

  it('relit toutes les cartes gardées, toutes extensions confondues', async () => {
    const store = newStore();
    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    expect(await store.readAll()).toEqual([]);

    await store.write('aaa', { cards: [makeCard({ id: 'a1', set: 'aaa' })], fetchedAt });
    await store.write('bbb', {
      cards: [makeCard({ id: 'b1', set: 'bbb' }), makeCard({ id: 'x1', set: 'bbx' })],
      fetchedAt,
      bonusSets: ['bbx'],
    });

    expect((await store.readAll()).map((card) => card.id).sort()).toEqual(['a1', 'b1', 'x1']);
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

  it('relit avec une extension les cartes bonus enregistrées avec elle', async () => {
    const store = newStore();
    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    const cards = [makeCard({ id: 'a1', set: 'aaa' }), makeCard({ id: 'x1', set: 'bon' })];
    await store.write('aaa', { cards, fetchedAt, bonusSets: ['bon'], format: 2 });

    const relu = await store.read('aaa');
    expect(relu?.bonusSets).toEqual(['bon']);
    expect(relu?.format).toBe(2);
    expect(relu?.cards.map((c) => c.id).sort()).toEqual(['a1', 'x1']);
  });

  it('signale un cache écrit avant les cartes bonus', async () => {
    const store = newStore();
    await db.meta.put({ key: cardsFetchedAtKey('tst'), value: new Date().toISOString() });
    const relu = await store.read('tst');
    expect(relu?.bonusSets).toBeUndefined();
    expect(relu?.format).toBeUndefined();
  });

  it('ignore une date corrompue', async () => {
    const store = newStore();
    await db.meta.put({ key: cardsFetchedAtKey('tst'), value: 'n’importe quoi' });
    await expect(store.read('tst')).resolves.toBeNull();
  });

  it('liste les extensions gardées et leurs extensions bonus, sans lire les cartes', async () => {
    const store = newStore();
    await expect(store.list()).resolves.toEqual([]);

    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    await store.write('bbb', { cards: [makeCard({ id: 'b1', set: 'bbb' })], fetchedAt });
    await store.write('aaa', {
      cards: [makeCard({ id: 'a1', set: 'aaa' }), makeCard({ id: 'x1', set: 'bon' })],
      fetchedAt,
      bonusSets: ['bon'],
      format: 3,
    });
    // Une autre valeur technique et une date abîmée ne comptent pas.
    await db.meta.put({ key: 'sets.fetchedAt', value: fetchedAt.toISOString() });
    await db.meta.put({ key: cardsFetchedAtKey('zzz'), value: 'n’importe quoi' });

    expect((await store.list()).sort((a, b) => a.setCode.localeCompare(b.setCode))).toEqual([
      { setCode: 'aaa', bonusSets: ['bon'] },
      { setCode: 'bbb', bonusSets: [] },
    ]);
  });
});
