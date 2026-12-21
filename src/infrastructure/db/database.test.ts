import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { describe, expect, it } from 'vitest';
import { makeCard, makeSet } from '../../test/fixtures';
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

    // La base s'ouvre directement à la dernière version : les tables de la v2 sont là.
    expect(v2.verno).toBeGreaterThanOrEqual(2);
    expect(v2.tables.map((t) => t.name)).toEqual(
      expect.arrayContaining(['cards', 'downloads', 'meta', 'sets', 'symbols']),
    );
    expect(await v2.sets.get('old')).toMatchObject({ code: 'old' });
    expect(await v2.meta.get('sets.fetchedAt')).toBeDefined();
    expect(await v2.cards.count()).toBe(0);

    await v2.delete();
  });

  it('migre une base de la version 2 vers la version 3 sans perdre cartes ni téléchargements', async () => {
    const nom = 'migration-v2-v3';

    // Base telle que la v0.2 l'a laissée.
    const v2 = new Dexie(nom);
    v2.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v2.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    await v2.table('cards').put(makeCard({ id: 'c1', set: 'tst' }));
    await v2
      .table('downloads')
      .put({ set: 'tst', downloadedAt: '2026-12-11T00:00:00.000Z', imageCount: 2, bytes: 10 });
    v2.close();

    const v3 = new CompagnonDatabase(nom);
    await v3.open();

    expect(v3.verno).toBeGreaterThanOrEqual(3);
    expect(v3.tables.map((t) => t.name)).toContain('pools');
    expect(await v3.cards.get('c1')).toMatchObject({ set: 'tst' });
    expect(await v3.downloads.get('tst')).toMatchObject({ bytes: 10 });
    expect(await v3.pools.count()).toBe(0);

    await v3.delete();
  });

  it('migre une base de la version 3 vers la version 4 sans perdre les lots', async () => {
    const nom = 'migration-v3-v4';

    // Base telle que la première moitié de la v0.3 l'a laissée.
    const v3 = new Dexie(nom);
    v3.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v3.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    v3.version(3).stores({ pools: 'id, set' });
    await v3.table('pools').put({ id: 'lot-1', set: 'tst', cards: [{ cardId: 'c1', qty: 2 }] });
    v3.close();

    const v4 = new CompagnonDatabase(nom);
    await v4.open();

    expect(v4.verno).toBeGreaterThanOrEqual(4);
    expect(v4.tables.map((t) => t.name)).toContain('decks');
    expect(await v4.pools.get('lot-1')).toMatchObject({ set: 'tst' });
    expect(await v4.decks.count()).toBe(0);

    await v4.delete();
  });

  it('migre une base de la version 4 vers la version 5 : lots au schéma 2, sans extension complémentaire', async () => {
    const nom = 'migration-v4-v5';
    const v4 = new Dexie(nom);
    v4.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v4.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    v4.version(3).stores({ pools: 'id, set' });
    v4.version(4).stores({ decks: 'id, set' });
    await v4.table('pools').put({
      schemaVersion: 1,
      id: 'lot-1',
      set: 'spm',
      cards: [{ cardId: 'c1', qty: 2 }],
    });
    v4.close();

    const v5 = new CompagnonDatabase(nom);
    await v5.open();

    expect(v5.verno).toBeGreaterThanOrEqual(5);
    expect(await v5.pools.get('lot-1')).toMatchObject({
      // Schéma 2 à la version 5, puis 3 à la version 9 : la base s'ouvre à la dernière.
      schemaVersion: 3,
      extraSets: [],
      cards: [{ cardId: 'c1', qty: 2 }],
    });

    await v5.delete();
  });

  it('migre une base de la version 5 vers la version 6 : decks au schéma 2, rien de mis de côté', async () => {
    const nom = 'migration-v5-v6';
    const v5 = new Dexie(nom);
    v5.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v5.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    v5.version(3).stores({ pools: 'id, set' });
    v5.version(4).stores({ decks: 'id, set' });
    v5.version(5).stores({});
    await v5.table('decks').put({
      schemaVersion: 1,
      id: 'deck-1',
      set: 'spm',
      cards: [{ cardId: 'c1', qty: 2 }],
    });
    v5.close();

    const v6 = new CompagnonDatabase(nom);
    await v6.open();

    expect(v6.verno).toBeGreaterThanOrEqual(6);
    expect(await v6.decks.get('deck-1')).toMatchObject({
      schemaVersion: 2,
      gathered: [],
      gatheredBasics: [],
      cards: [{ cardId: 'c1', qty: 2 }],
    });

    await v6.delete();
  });

  it('migre une base de la version 6 vers la version 7 : une table d’images de fond, vide', async () => {
    const nom = 'migration-v6-v7';
    const v6 = new Dexie(nom);
    v6.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v6.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    v6.version(3).stores({ pools: 'id, set' });
    v6.version(4).stores({ decks: 'id, set' });
    v6.version(5).stores({});
    v6.version(6).stores({});
    await v6.table('decks').put({ schemaVersion: 2, id: 'deck-1', set: 'spm', cards: [] });
    v6.close();

    const v7 = new CompagnonDatabase(nom);
    await v7.open();

    expect(v7.verno).toBeGreaterThanOrEqual(7);
    expect(await v7.backgrounds.count()).toBe(0);
    expect(await v7.decks.get('deck-1')).toMatchObject({ id: 'deck-1' });

    await v7.delete();
  });

  /** Une base telle que la version 7 l'a laissée, avec ces images de fond. */
  async function baseV7(nom: string, cles: string[]) {
    const v7 = new Dexie(nom);
    v7.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v7.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    v7.version(3).stores({ pools: 'id, set' });
    v7.version(4).stores({ decks: 'id, set' });
    v7.version(5).stores({});
    v7.version(6).stores({});
    v7.version(7).stores({ backgrounds: 'key' });
    await v7.table('backgrounds').bulkPut(
      cles.map((key) => ({
        key,
        type: 'image/webp',
        bytes: new TextEncoder().encode(`image ${key}`).buffer,
        updatedAt: '2026-12-19T00:00:00.000Z',
      })),
    );
    v7.close();
  }

  const contenu = (record: { bytes: ArrayBuffer } | undefined) =>
    record ? new TextDecoder().decode(record.bytes) : undefined;

  it('migre une base de la version 7 vers la version 8 : les images « toile » et « cosmos » passent sous « spm » et « trk »', async () => {
    const nom = 'migration-v7-v8';
    await baseV7(nom, ['toile', 'cosmos', 'blb']);

    const v8 = new CompagnonDatabase(nom);
    await v8.open();

    expect(v8.verno).toBeGreaterThanOrEqual(8);
    expect((await v8.backgrounds.toCollection().primaryKeys()).sort()).toEqual([
      'blb',
      'spm',
      'trk',
    ]);
    // L'image est déplacée telle quelle : type, contenu et date restent ceux d'avant.
    expect(await v8.backgrounds.get('spm')).toMatchObject({
      key: 'spm',
      type: 'image/webp',
      updatedAt: '2026-12-19T00:00:00.000Z',
    });
    expect(contenu(await v8.backgrounds.get('spm'))).toBe('image toile');
    expect(contenu(await v8.backgrounds.get('trk'))).toBe('image cosmos');
    // Une image déjà rangée sous le code d'une extension ne bouge pas.
    expect(contenu(await v8.backgrounds.get('blb'))).toBe('image blb');

    await v8.delete();
  });

  it('migre une base de la version 7 vers la version 8 : l’image de l’extension passe avant l’ancienne, supprimée', async () => {
    const nom = 'migration-v7-v8-deja-la';
    await baseV7(nom, ['toile', 'spm', 'cosmos']);

    const v8 = new CompagnonDatabase(nom);
    await v8.open();

    expect((await v8.backgrounds.toCollection().primaryKeys()).sort()).toEqual(['spm', 'trk']);
    // « spm » avait déjà sa propre image : elle est gardée, celle de « toile » est supprimée.
    expect(contenu(await v8.backgrounds.get('spm'))).toBe('image spm');
    expect(contenu(await v8.backgrounds.get('trk'))).toBe('image cosmos');

    await v8.delete();
  });

  it('migre une base de la version 7 vers la version 8 sans image de fond', async () => {
    const nom = 'migration-v7-v8-vide';
    await baseV7(nom, []);

    const v8 = new CompagnonDatabase(nom);
    await v8.open();

    expect(v8.verno).toBeGreaterThanOrEqual(8);
    expect(await v8.backgrounds.count()).toBe(0);

    await v8.delete();
  });

  it('migre une base de la version 8 vers la version 9 : lots au schéma 3, sans graine', async () => {
    const nom = 'migration-v8-v9';
    const v8 = new Dexie(nom);
    v8.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
    v8.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
    v8.version(3).stores({ pools: 'id, set' });
    v8.version(4).stores({ decks: 'id, set' });
    v8.version(5).stores({});
    v8.version(6).stores({});
    v8.version(7).stores({ backgrounds: 'key' });
    v8.version(8).stores({});
    const lot = {
      schemaVersion: 2,
      id: 'lot-1',
      name: 'Avant-première',
      set: 'spm',
      extraSets: ['mar'],
      origin: 'real',
      createdAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
      cards: [{ cardId: 'c1', qty: 2 }],
    };
    await v8.table('pools').put(lot);
    v8.close();

    const v9 = new CompagnonDatabase(nom);
    await v9.open();

    expect(v9.verno).toBeGreaterThanOrEqual(9);
    const migre = await v9.pools.get('lot-1');
    // Tout est gardé tel quel ; seul le numéro de schéma change, et aucune graine n'apparaît.
    expect(migre).toEqual({ ...lot, schemaVersion: 3 });
    expect(migre).not.toHaveProperty('seed');

    await v9.delete();
  });
});
