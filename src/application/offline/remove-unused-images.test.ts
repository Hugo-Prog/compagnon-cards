import { describe, expect, it } from 'vitest';
import type { Card } from '../../domain/cards/card';
import { makeCard } from '../../test/fixtures';
import { MemoryImageCache } from '../../test/offline-fakes';
import type { CardStore } from '../ports/card-store';
import { createRemoveUnusedImages } from './remove-unused-images';

const adresse = (version: string, n: number | string, extension: string) =>
  `https://images.test/${version}/${String(n)}.${extension}?1700000000`;

/** Images JPEG qu'une carte avait avant le passage aux images WebP. */
const jpeg = (n: number) => [adresse('small', n, 'jpg'), adresse('normal', n, 'jpg')];
/** Images WebP gardées pour une carte. */
const webp = (n: number) => [adresse('thumb', n, 'webp'), adresse('grid', n, 'webp')];

/** Carte en cache avec ses images WebP. */
const carte = (n: number, set = 'tst') =>
  makeCard({
    id: `c${String(n)}`,
    set,
    images: {
      small: adresse('thumb', n, 'webp'),
      normal: adresse('grid', n, 'webp'),
      artCrop: adresse('art', n, 'webp'),
    },
  });

/** Carte en cache qui n'a pas encore été rechargée : images JPEG. */
const carteJpeg = (n: number, set = 'tst') =>
  makeCard({
    id: `c${String(n)}`,
    set,
    images: {
      small: adresse('small', n, 'jpg'),
      normal: adresse('normal', n, 'jpg'),
      artCrop: adresse('art_crop', n, 'jpg'),
    },
  });

const ICONE = 'https://icons.test/card-symbols/R.svg';

function setup(cartes: Card[], gardees: string[]) {
  const images = new MemoryImageCache();
  for (const url of gardees) images.stored.set(url, { bytes: 1 });
  const cardStore: CardStore = {
    read: () => Promise.resolve(null),
    write: () => Promise.resolve(),
    list: () => Promise.resolve([]),
    readAll: () => Promise.resolve(cartes),
  };
  return { images, removeUnused: createRemoveUnusedImages({ cardStore, images }) };
}

const restantes = (images: MemoryImageCache) => [...images.stored.keys()];

describe('removeUnusedImages', () => {
  it('supprime les images JPEG qu’aucune carte n’affiche plus, et garde les images WebP', async () => {
    const { images, removeUnused } = setup(
      [carte(1), carte(2)],
      [...jpeg(1), ...jpeg(2), ...webp(1), ...webp(2)],
    );

    await removeUnused();

    expect(restantes(images)).toEqual([...webp(1), ...webp(2)]);
  });

  it('retrouve des images orphelines dont plus aucune carte ne garde la trace', async () => {
    // Les cartes qui les désignaient ont disparu du cache (liste revenue vide, puis rechargée).
    const { images, removeUnused } = setup([carte(1)], [...jpeg(7), ...jpeg(8), ...webp(1)]);

    await removeUnused();

    expect(restantes(images)).toEqual(webp(1));
  });

  it('garde les images JPEG d’une extension dont les cartes ne sont pas encore rechargées', async () => {
    const { images, removeUnused } = setup(
      [carte(1, 'aaa'), carteJpeg(2, 'bbb')],
      [...jpeg(1), ...webp(1), ...jpeg(2)],
    );

    await removeUnused();

    // Hors ligne, « bbb » s'affiche encore avec ses images JPEG.
    expect(restantes(images)).toEqual([...webp(1), ...jpeg(2)]);
  });

  it('garde les images d’un téléchargement interrompu, pour qu’il reprenne', async () => {
    // Seule la vignette de la carte 2 est arrivée avant la coupure.
    const { images, removeUnused } = setup([carte(1), carte(2)], [...webp(1), webp(2)[0] ?? '']);

    await removeUnused();

    expect(restantes(images)).toHaveLength(3);
  });

  it('garde les images des faces d’une carte recto verso', async () => {
    const recto = adresse('thumb', 'recto', 'webp');
    const verso = adresse('grid', 'verso', 'webp');
    const double = makeCard({
      id: 'double',
      images: undefined,
      faces: [
        {
          name: 'Recto',
          typeLine: 'Créature',
          images: { small: recto, normal: recto, artCrop: recto },
        },
        {
          name: 'Verso',
          typeLine: 'Créature',
          images: { small: verso, normal: verso, artCrop: verso },
        },
      ],
    });
    const { images, removeUnused } = setup([double], [recto, verso, ...jpeg(1)]);

    await removeUnused();

    expect(restantes(images)).toEqual([recto, verso]);
  });

  it('ne touche jamais aux icônes de mana, servies depuis une autre origine', async () => {
    const { images, removeUnused } = setup([carte(1)], [ICONE, ...jpeg(1), ...webp(1)]);

    await removeUnused();

    expect(restantes(images)).toEqual([ICONE, ...webp(1)]);
  });

  it('reconnaît une image dont l’adresse est écrite autrement dans la carte et dans le cache', async () => {
    // Le cache range les adresses sous leur forme normale (hôte en minuscules, port omis).
    const ecriteAutrement = makeCard({
      id: 'c1',
      images: {
        small: 'HTTPS://Images.Test:443/thumb/1.webp?1700000000',
        normal: adresse('grid', 1, 'webp'),
        artCrop: adresse('art', 1, 'webp'),
      },
    });
    const { images, removeUnused } = setup([ecriteAutrement], [...webp(1), ...jpeg(1)]);

    await removeUnused();

    expect(restantes(images)).toEqual(webp(1));
  });

  it('sans aucune carte en cache, ne supprime rien', async () => {
    const { images, removeUnused } = setup([], [...jpeg(1), ...webp(1), ICONE]);

    await removeUnused();

    expect(restantes(images)).toHaveLength(5);
  });

  it('ignore les adresses illisibles, dans les cartes comme dans le cache', async () => {
    const illisible = makeCard({
      id: 'illisible',
      images: { small: 'pas une adresse', normal: 'non plus', artCrop: '' },
    });
    const { images, removeUnused } = setup(
      [illisible, carte(1)],
      ['clé étrange', ...jpeg(1), ...webp(1)],
    );

    await removeUnused();

    expect(restantes(images)).toEqual(['clé étrange', ...webp(1)]);
  });

  it('n’appelle pas la suppression quand tout sert encore', async () => {
    const { images, removeUnused } = setup([carte(1)], webp(1));
    let suppressions = 0;
    const remove = images.remove.bind(images);
    images.remove = (urls) => {
      suppressions += 1;
      return remove(urls);
    };

    await removeUnused();

    expect(suppressions).toBe(0);
    expect(restantes(images)).toEqual(webp(1));
  });

  it('ne supprime rien si les cartes en cache ne peuvent pas être lues', async () => {
    const images = new MemoryImageCache();
    for (const url of jpeg(1)) images.stored.set(url, { bytes: 1 });
    const cardStore: CardStore = {
      read: () => Promise.resolve(null),
      write: () => Promise.resolve(),
      list: () => Promise.resolve([]),
      readAll: () => Promise.reject(new Error('IndexedDB indisponible')),
    };

    await expect(createRemoveUnusedImages({ cardStore, images })()).rejects.toThrow('IndexedDB');

    expect(restantes(images)).toEqual(jpeg(1));
  });
});
