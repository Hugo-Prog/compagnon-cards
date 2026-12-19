import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Deck } from '../../domain/deck/deck';
import { CompagnonDatabase } from './database';
import { DexieDeckStore } from './dexie-deck-store';

let db: CompagnonDatabase;

afterEach(async () => {
  await db.delete();
});

const deck = (id: string, set: string): Deck => ({
  schemaVersion: 2,
  id,
  name: `Deck ${id}`,
  set,
  poolIds: ['lot-1'],
  createdAt: new Date('2026-12-11T10:00:00Z'),
  updatedAt: new Date('2026-12-11T11:00:00Z'),
  cards: [{ cardId: 'ours', qty: 2 }],
  gathered: [{ cardId: 'ours', qty: 1 }],
  gatheredBasics: ['G'],
});

describe('DexieDeckStore', () => {
  it('enregistre, relit, liste par extension et supprime les decks', async () => {
    db = new CompagnonDatabase('test-decks');
    const store = new DexieDeckStore(db);
    await store.save(deck('a', 'spm'));
    await store.save(deck('b', 'fdn'));

    expect(await store.get('a')).toEqual(deck('a', 'spm'));
    expect(await store.get('absent')).toBeNull();
    expect((await store.list('spm')).map((d) => d.id)).toEqual(['a']);
    expect(await store.list()).toHaveLength(2);

    await store.remove('a');
    expect(await store.list('spm')).toEqual([]);
  });

  it('lit un deck d’avant le schéma 2 avec des listes vides de cartes mises de côté', async () => {
    db = new CompagnonDatabase('test-decks-ancien');
    await db.decks.put({
      schemaVersion: 1,
      id: 'a',
      name: 'Deck a',
      set: 'spm',
      poolIds: [],
      createdAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T11:00:00.000Z',
      cards: [{ cardId: 'ours', qty: 2 }],
    });
    expect(await new DexieDeckStore(db).get('a')).toMatchObject({
      gathered: [],
      gatheredBasics: [],
    });
  });

  it('ne range que des identifiants et des quantités, dates en texte', async () => {
    db = new CompagnonDatabase('test-decks-format');
    const store = new DexieDeckStore(db);
    const withExtra = {
      ...deck('a', 'spm'),
      cards: [{ cardId: 'ours', qty: 2, name: 'Ours', image: 'https://exemple.test/ours.jpg' }],
    };
    await store.save(withExtra);
    const record = await db.decks.get('a');
    expect(record?.cards).toEqual([{ cardId: 'ours', qty: 2 }]);
    expect(record?.createdAt).toBe('2026-12-11T10:00:00.000Z');
  });
});
