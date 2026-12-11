import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { CompagnonDatabase } from './database';

describe('CompagnonDatabase', () => {
  it('migre une base de la version 1 vers la version 2 sans perdre les extensions', async () => {
    const nom = 'migration-v1-v2';

    // Base telle que la v0.1 l'a laissée sur l'appareil du joueur.
    const v1 = new Dexie(nom);
    v1.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    await v1.table('sets').put(makeSet({ code: 'old' }));
    await v1.table('meta').put({ key: 'sets.fetchedAt', value: '2026-12-01T00:00:00.000Z' });
    v1.close();

    // Ouverture par la v0.2.
    const v2 = new CompagnonDatabase(nom);
    await v2.open();

    expect(v2.verno).toBe(2);
    expect(v2.tables.map((t) => t.name).sort()).toEqual([
      'cards',
      'downloads',
      'meta',
      'sets',
      'symbols',
    ]);
    expect(await v2.sets.get('old')).toMatchObject({ code: 'old' });
    expect(await v2.meta.get('sets.fetchedAt')).toBeDefined();
    expect(await v2.cards.count()).toBe(0);

    await v2.delete();
  });
});
