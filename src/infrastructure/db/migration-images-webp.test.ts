import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { CARDS_FORMAT, createLoadSetCards } from '../../application/cards/load-set-cards';
import { createKeepSetOffline } from '../../application/offline/keep-set-offline';
import { createRemoveOfflineSet } from '../../application/offline/remove-offline-set';
import { createRemoveUnusedImages } from '../../application/offline/remove-unused-images';
import {
  createRenewOfflineSet,
  withOfflineRenewal,
} from '../../application/offline/renew-offline-set';
import type { Card } from '../../domain/cards/card';
import { needsRedownload, OFFLINE_IMAGE_FORMAT } from '../../domain/offline/offline-set';
import { makeCard } from '../../test/fixtures';
import { fakeDeviceStorage, MemoryImageCache } from '../../test/offline-fakes';
import { CompagnonDatabase } from './database';
import { DexieCardStore } from './dexie-card-store';
import { DexieOfflineSetStore } from './dexie-offline-set-store';

/**
 * Migration d'un appareil mis à jour depuis la 0.4.0-beta.1 : ses cartes en cache portent
 * les adresses des images JPEG (que Scryfall retire après le 1er janvier 2027) et ses
 * extensions gardées hors ligne ont ces images-là dans le Cache Storage.
 */
const NOM = 'migration-images-webp';
const GARDEE_LE = '2026-12-11T10:00:00.000Z';
const MAINTENANT = new Date('2026-12-28T09:00:00Z');
const clock = { now: () => MAINTENANT };

const adresse = (version: string, n: number, extension: string) =>
  `https://cards.example.test/${version}/front/c/0/carte-${String(n)}.${extension}?1700000000`;

/** Carte telle que la 0.4.0-beta.1 l'a rangée : images JPEG, illustration seule obligatoire. */
const carteJpeg = (n: number): Card =>
  makeCard({
    id: `carte-${String(n)}`,
    collectorNumber: String(n),
    images: {
      small: adresse('small', n, 'jpg'),
      normal: adresse('normal', n, 'jpg'),
      artCrop: adresse('art_crop', n, 'jpg'),
    },
  });

/** La même carte rechargée par la 0.4.0-beta.2 : images WebP. */
const carteWebp = (n: number): Card =>
  makeCard({
    id: `carte-${String(n)}`,
    collectorNumber: String(n),
    images: {
      small: adresse('thumb', n, 'webp'),
      normal: adresse('grid', n, 'webp'),
      artCrop: adresse('art', n, 'webp'),
    },
  });

const IMAGES_JPEG = [1, 2].flatMap((n) => [
  adresse('small', n, 'jpg'),
  adresse('normal', n, 'jpg'),
]);
const IMAGES_WEBP = [1, 2].flatMap((n) => [
  adresse('thumb', n, 'webp'),
  adresse('grid', n, 'webp'),
]);

/** Base et cache d'images tels que la 0.4.0-beta.1 les a laissés, extension « tst » gardée hors ligne. */
async function appareilBeta1() {
  const beta1 = new Dexie(NOM);
  beta1.version(1).stores({ sets: 'code, releasedAt', meta: 'key' });
  beta1.version(2).stores({ cards: 'id, set', downloads: 'set', symbols: 'symbol' });
  beta1.version(3).stores({ pools: 'id, set' });
  beta1.version(4).stores({ decks: 'id, set' });
  beta1.version(5).stores({});
  beta1.version(6).stores({});
  await beta1.table('cards').bulkPut([carteJpeg(1), carteJpeg(2)]);
  await beta1.table('meta').bulkPut([
    { key: 'cards.tst.fetchedAt', value: GARDEE_LE },
    { key: 'cards.tst.bonusSets', value: '' },
    { key: 'cards.tst.format', value: '2' },
  ]);
  await beta1
    .table('downloads')
    .put({ set: 'tst', downloadedAt: GARDEE_LE, imageCount: 4, bytes: 400_000 });
  await beta1.table('pools').put({
    schemaVersion: 2,
    id: 'lot-1',
    set: 'tst',
    extraSets: [],
    cards: [{ cardId: 'carte-1', qty: 2 }],
  });
  await beta1.table('decks').put({
    schemaVersion: 2,
    id: 'deck-1',
    set: 'tst',
    cards: [{ cardId: 'carte-2', qty: 1 }],
    gathered: [],
    gatheredBasics: [],
  });
  beta1.close();

  const images = new MemoryImageCache();
  for (const url of IMAGES_JPEG) images.stored.set(url, { bytes: 100_000 });
  return images;
}

/** La 0.4.0-beta.2 ouverte sur cet appareil, branchée comme dans la racine de composition. */
function ouvrirBeta2(images: MemoryImageCache, scryfall: () => Promise<Card[]>) {
  const db = new CompagnonDatabase(NOM);
  const cardStore = new DexieCardStore(db);
  const offlineSets = new DexieOfflineSetStore(db);
  const loadSetCards = createLoadSetCards({
    catalog: { fetchSetCards: scryfall },
    store: cardStore,
    clock,
  });
  const removeUnusedImages = createRemoveUnusedImages({ cardStore, images });
  const keepSetOffline = createKeepSetOffline({
    loadSetCards,
    loadSymbols: () => Promise.resolve([]),
    images,
    offlineSets,
    storage: fakeDeviceStorage(),
    clock,
    removeUnusedImages,
  });
  const removeOfflineSet = createRemoveOfflineSet({
    cardStore,
    images,
    offlineSets,
    removeUnusedImages,
  });
  // Chargement des cartes par un écran : il relance tout seul le téléchargement d'une
  // extension gardée avec d'anciennes images. `automatiques` suit ces téléchargements.
  const automatiques: Promise<unknown>[] = [];
  const ouvrirUnEcran = withOfflineRenewal(
    loadSetCards,
    createRenewOfflineSet({
      offlineSets,
      canDownload: () => scryfall !== horsLigne,
      startDownload: (code) => {
        automatiques.push(keepSetOffline(code).catch((error: unknown) => error));
      },
    }),
  );
  return {
    db,
    offlineSets,
    loadSetCards,
    keepSetOffline,
    removeOfflineSet,
    ouvrirUnEcran,
    automatiques,
  };
}

/** Laisse aboutir la remise à jour lancée sans attendre par l'ouverture d'un écran. */
async function finDesTelechargements(automatiques: Promise<unknown>[]) {
  await expect.poll(() => automatiques.length).toBeGreaterThan(0);
  return Promise.all(automatiques);
}

const horsLigne = () => Promise.reject(new Error('hors ligne'));
const enLigne = () => Promise.resolve([carteWebp(1), carteWebp(2)]);
const gardees = (images: MemoryImageCache) => [...images.stored.keys()];

let db: CompagnonDatabase | undefined;

afterEach(async () => {
  await db?.delete();
  db = undefined;
});

describe('appareil mis à jour depuis la 0.4.0-beta.1 (images JPEG)', () => {
  it('ne change ni la structure de la base, ni les lots, ni les decks', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, horsLigne);
    db = appli.db;
    await db.open();

    // Le correctif n'ajoute aucune version à la base et ne réécrit aucune ligne à l'ouverture.
    // Les versions 7 à 9 viennent d'ailleurs (images de fond de la Partie, fin des ambiances
    // dessinées, v0.5) : aucune ne touche aux cartes, aux lots ni aux decks.
    expect(db.verno).toBe(9);
    expect(await db.pools.get('lot-1')).toMatchObject({ cards: [{ cardId: 'carte-1', qty: 2 }] });
    expect(await db.decks.get('deck-1')).toMatchObject({ cards: [{ cardId: 'carte-2', qty: 1 }] });
    expect(await db.downloads.get('tst')).toEqual({
      set: 'tst',
      downloadedAt: GARDEE_LE,
      imageCount: 4,
      bytes: 400_000,
    });
  });

  it('sans réseau, continue d’afficher les cartes et les images qu’il a', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, horsLigne);
    db = appli.db;

    const result = await appli.loadSetCards('tst');

    expect(result.source).toBe('stale-cache');
    expect(result.fetchedAt).toEqual(new Date(GARDEE_LE));
    // Les cartes gardent leurs adresses JPEG, et ces images sont toujours dans le cache.
    expect(result.cards.map((card) => card.images?.small)).toEqual([
      adresse('small', 1, 'jpg'),
      adresse('small', 2, 'jpg'),
    ]);
    expect(gardees(images)).toEqual(IMAGES_JPEG);
    expect((await db.meta.get('cards.tst.format'))?.value).toBe('2');
  });

  it('n’annonce plus complète l’extension gardée hors ligne, sans la retirer de la liste', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, horsLigne);
    db = appli.db;

    const [gardee] = await appli.offlineSets.list();

    expect(gardee).toMatchObject({ set: 'tst', imageCount: 4, bytes: 400_000 });
    expect(gardee && needsRedownload(gardee)).toBe(true);
  });

  it('en ligne, recharger les cartes n’efface rien de ce que l’appareil garde', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, enLigne);
    db = appli.db;

    const result = await appli.loadSetCards('tst');

    expect(result.source).toBe('network');
    expect(result.cards.map((card) => card.images?.normal)).toEqual([
      adresse('grid', 1, 'webp'),
      adresse('grid', 2, 'webp'),
    ]);
    expect((await db.cards.get('carte-1'))?.images?.small).toBe(adresse('thumb', 1, 'webp'));
    expect((await db.meta.get('cards.tst.format'))?.value).toBe(String(CARDS_FORMAT));
    // Les images JPEG ne partent qu'une fois les images WebP téléchargées.
    expect(gardees(images)).toEqual(IMAGES_JPEG);
    const [gardee] = await appli.offlineSets.list();
    expect(gardee && needsRedownload(gardee)).toBe(true);
  });

  it('en ligne, ouvrir un écran suffit : l’extension gardée est remise à jour toute seule', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, enLigne);
    db = appli.db;

    // Decks, Mes cartes ou la galerie : le joueur ne touche à aucun bouton.
    const result = await appli.ouvrirUnEcran('tst');
    expect(result.source).toBe('network');
    await finDesTelechargements(appli.automatiques);

    // Ses images WebP sont là, ses images JPEG ont libéré la place, et elle est de nouveau complète.
    expect(gardees(images)).toEqual(IMAGES_WEBP);
    expect(await db.downloads.get('tst')).toMatchObject({
      imageCount: 4,
      imageFormat: OFFLINE_IMAGE_FORMAT,
    });
    const [gardee] = await appli.offlineSets.list();
    expect(gardee && needsRedownload(gardee)).toBe(false);
  });

  it('une remise à jour interrompue ne perd rien, et reprend à l’ouverture suivante de l’appli', async () => {
    const images = await appareilBeta1();
    let appli = ouvrirBeta2(images, enLigne);
    db = appli.db;
    images.failing.add(adresse('grid', 2, 'webp'));

    await appli.ouvrirUnEcran('tst');
    const [echec] = await finDesTelechargements(appli.automatiques);

    expect(echec).toBeInstanceOf(Error);
    // Rien n'est effacé : les images JPEG et les trois images WebP arrivées restent.
    expect(gardees(images)).toEqual([...IMAGES_JPEG, ...IMAGES_WEBP.slice(0, 3)]);
    // Dans la même ouverture de l'appli, pas de seconde tentative automatique.
    await appli.ouvrirUnEcran('tst');
    expect(appli.automatiques).toHaveLength(1);

    // L'appli est rouverte, le réseau va mieux : cartes déjà à jour en cache, reprise automatique.
    db.close();
    images.failing.clear();
    appli = ouvrirBeta2(images, enLigne);
    db = appli.db;
    expect((await appli.ouvrirUnEcran('tst')).source).toBe('cache');
    await finDesTelechargements(appli.automatiques);

    expect(gardees(images)).toEqual(IMAGES_WEBP);
    const [gardee] = await appli.offlineSets.list();
    expect(gardee && needsRedownload(gardee)).toBe(false);
  });

  it('sans réseau, ouvrir un écran ne lance aucun téléchargement', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, horsLigne);
    db = appli.db;

    expect((await appli.ouvrirUnEcran('tst')).source).toBe('stale-cache');
    await Promise.resolve();

    expect(appli.automatiques).toEqual([]);
    expect(gardees(images)).toEqual(IMAGES_JPEG);
  });

  it('« Retélécharger les images » rend l’extension de nouveau complète', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, enLigne);
    db = appli.db;

    // Le téléchargement recharge lui-même les cartes s'il le faut.
    const entry = await appli.keepSetOffline('tst');

    expect(entry).toMatchObject({ downloadedAt: MAINTENANT, imageCount: 4 });
    expect(gardees(images)).toEqual(IMAGES_WEBP);
    expect(await db.downloads.get('tst')).toMatchObject({ imageFormat: OFFLINE_IMAGE_FORMAT });
    const [gardee] = await appli.offlineSets.list();
    expect(gardee && needsRedownload(gardee)).toBe(false);
  });

  it('sans réseau, « Retélécharger les images » échoue sans rien supprimer ni rien prétendre', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, horsLigne);
    db = appli.db;

    // Les images JPEG sont toutes là : sans ce refus, l'extension passerait pour à jour.
    await expect(appli.keepSetOffline('tst')).rejects.toThrow('Cartes à recharger');

    expect(gardees(images)).toEqual(IMAGES_JPEG);
    const [gardee] = await appli.offlineSets.list();
    expect(gardee && needsRedownload(gardee)).toBe(true);
    expect(gardee?.downloadedAt).toEqual(new Date(GARDEE_LE));
  });

  it('un téléchargement interrompu laisse l’extension à retélécharger, puis reprend', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, enLigne);
    db = appli.db;
    images.failing.add(adresse('grid', 2, 'webp'));

    await expect(appli.keepSetOffline('tst')).rejects.toThrow('non téléchargée');
    const [incomplete] = await appli.offlineSets.list();
    expect(incomplete && needsRedownload(incomplete)).toBe(true);
    // Les images JPEG ne sont pas supprimées tant que le téléchargement n'est pas allé au bout.
    expect(gardees(images)).toEqual([...IMAGES_JPEG, ...IMAGES_WEBP.slice(0, 3)]);

    images.failing.clear();
    await appli.keepSetOffline('tst');
    expect(gardees(images)).toEqual(IMAGES_WEBP);
    const [complete] = await appli.offlineSets.list();
    expect(complete && needsRedownload(complete)).toBe(false);
  });

  it('supprimer l’extension avant de l’avoir rechargée retire bien ses images JPEG', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, horsLigne);
    db = appli.db;

    await appli.removeOfflineSet('tst');

    expect(gardees(images)).toEqual([]);
    expect(await appli.offlineSets.list()).toEqual([]);
  });

  it('supprimer l’extension après le rechargement de ses cartes retire aussi ses images JPEG', async () => {
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, enLigne);
    db = appli.db;
    await appli.loadSetCards('tst');
    expect(gardees(images)).toEqual(IMAGES_JPEG);

    await appli.removeOfflineSet('tst');

    // Plus aucune carte ne désigne ces images : sans le balayage, elles resteraient sans
    // aucun moyen de les supprimer.
    expect(gardees(images)).toEqual([]);
    expect(await appli.offlineSets.list()).toEqual([]);
  });

  it('retrouve et supprime des images JPEG dont les cartes ont disparu du cache', async () => {
    // L'ancienne version, ouverte après le 1er janvier, a enregistré une liste de cartes vide :
    // plus rien ne désigne les images JPEG gardées.
    const images = await appareilBeta1();
    const appli = ouvrirBeta2(images, enLigne);
    db = appli.db;
    await db.cards.clear();

    await appli.keepSetOffline('tst');

    expect(gardees(images)).toEqual(IMAGES_WEBP);
    await appli.removeOfflineSet('tst');
    expect(gardees(images)).toEqual([]);
  });
});
