import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Pool } from '../../domain/collection/pool';
import { CompagnonDatabase } from './database';
import { DexiePoolStore } from './dexie-pool-store';

let db: CompagnonDatabase;

afterEach(async () => {
  await db.delete();
});

const lot = (id: string, set: string): Pool => ({
  schemaVersion: 3,
  id,
  name: `Lot ${id}`,
  set,
  extraSets: ['bon'],
  origin: 'real',
  createdAt: new Date('2026-12-11T10:00:00Z'),
  updatedAt: new Date('2026-12-11T11:00:00Z'),
  cards: [{ cardId: 'ours', qty: 2 }],
});

describe('DexiePoolStore', () => {
  it('enregistre, relit, liste par extension et supprime les lots', async () => {
    db = new CompagnonDatabase('test-pools');
    const store = new DexiePoolStore(db);
    await store.save(lot('a', 'spm'));
    await store.save(lot('b', 'fdn'));

    expect(await store.get('a')).toEqual(lot('a', 'spm'));
    expect(await store.get('absent')).toBeNull();
    expect((await store.list('spm')).map((p) => p.id)).toEqual(['a']);
    expect(await store.list()).toHaveLength(2);

    await store.remove('a');
    expect(await store.list('spm')).toEqual([]);
  });

  it('ne range que des identifiants et des quantités, dates en texte', async () => {
    db = new CompagnonDatabase('test-pools-contenu');
    const store = new DexiePoolStore(db);
    const avecIntrus = {
      ...lot('a', 'spm'),
      cards: [{ cardId: 'ours', qty: 2, name: 'Ours', prix: 3 }],
    };

    await store.save(avecIntrus);

    const brut = await db.pools.get('a');
    expect(brut?.cards).toEqual([{ cardId: 'ours', qty: 2 }]);
    expect(brut?.createdAt).toBe('2026-12-11T10:00:00.000Z');
  });

  it('relit un lot rangé sans extension complémentaire', async () => {
    db = new CompagnonDatabase('test-pools-ancien');
    const store = new DexiePoolStore(db);
    await db.pools.put({
      schemaVersion: 1,
      id: 'ancien',
      name: 'Ancien',
      set: 'tst',
      origin: 'real',
      createdAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
      cards: [],
    });
    expect((await store.get('ancien'))?.extraSets).toEqual([]);
  });

  it('garde la graine d’un lot simulé, et n’en invente pas pour un lot réel', async () => {
    db = new CompagnonDatabase('test-pools-graine');
    const store = new DexiePoolStore(db);
    await store.save({ ...lot('s', 'spm'), origin: 'virtual', seed: 'graine-1' });
    await store.save(lot('r', 'spm'));

    expect(await store.get('s')).toMatchObject({ origin: 'virtual', seed: 'graine-1' });
    expect((await db.pools.get('s'))?.seed).toBe('graine-1');
    expect(await store.get('r')).not.toHaveProperty('seed');
    expect(await db.pools.get('r')).not.toHaveProperty('seed');
  });
});
