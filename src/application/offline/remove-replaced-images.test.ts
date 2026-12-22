import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { MemoryImageCache } from '../../test/offline-fakes';
import { createRemoveReplacedImages } from './remove-replaced-images';

/** Carte telle que la 0.4.0-beta.1 l'a gardée : adresses des images JPEG. */
const ancienne = (n: number) =>
  makeCard({
    id: `c${String(n)}`,
    images: {
      small: `https://images.test/small/${String(n)}.jpg`,
      normal: `https://images.test/normal/${String(n)}.jpg`,
      artCrop: `https://images.test/art_crop/${String(n)}.jpg`,
    },
  });

/** La même carte rechargée : adresses des images WebP. */
const nouvelle = (n: number) =>
  makeCard({
    id: `c${String(n)}`,
    images: {
      small: `https://images.test/thumb/${String(n)}.webp`,
      normal: `https://images.test/grid/${String(n)}.webp`,
      artCrop: `https://images.test/art/${String(n)}.webp`,
    },
  });

function setup(...urls: string[]) {
  const images = new MemoryImageCache();
  for (const url of urls) images.stored.set(url, { bytes: 1 });
  return { images, removeReplaced: createRemoveReplacedImages({ images }) };
}

const gardees = (images: MemoryImageCache) => [...images.stored.keys()];

describe('removeReplacedImages', () => {
  it('supprime les images JPEG gardées quand les cartes reviennent avec des images WebP', async () => {
    const autre = 'https://images.test/small/autre-extension.jpg';
    const { images, removeReplaced } = setup(
      'https://images.test/small/1.jpg',
      'https://images.test/normal/1.jpg',
      'https://images.test/small/2.jpg',
      'https://images.test/normal/2.jpg',
      autre,
    );

    await removeReplaced([ancienne(1), ancienne(2)], [nouvelle(1), nouvelle(2)]);

    expect(gardees(images)).toEqual([autre]);
  });

  it('ne touche à rien quand les adresses n’ont pas changé', async () => {
    const { images, removeReplaced } = setup(
      'https://images.test/thumb/1.webp',
      'https://images.test/grid/1.webp',
    );

    await removeReplaced([nouvelle(1)], [nouvelle(1)]);

    expect(gardees(images)).toHaveLength(2);
  });

  it('ne supprime que l’image dont l’adresse a changé', async () => {
    const { images, removeReplaced } = setup(
      'https://images.test/thumb/1.webp',
      'https://images.test/grid/1.webp',
    );
    const rescannee = makeCard({
      id: 'c1',
      images: {
        small: 'https://images.test/thumb/1.webp',
        normal: 'https://images.test/grid/1.webp?2',
      },
    });

    await removeReplaced([nouvelle(1)], [rescannee]);

    expect(gardees(images)).toEqual(['https://images.test/thumb/1.webp']);
  });

  it('garde tout si le rechargement revient vide', async () => {
    const { images, removeReplaced } = setup(
      'https://images.test/small/1.jpg',
      'https://images.test/normal/1.jpg',
    );

    await removeReplaced([ancienne(1)], []);

    expect(gardees(images)).toHaveLength(2);
  });

  it('garde les images d’une carte disparue ou revenue sans image', async () => {
    const { images, removeReplaced } = setup(
      'https://images.test/small/1.jpg',
      'https://images.test/normal/1.jpg',
      'https://images.test/small/2.jpg',
      'https://images.test/normal/2.jpg',
      'https://images.test/small/3.jpg',
      'https://images.test/normal/3.jpg',
    );

    await removeReplaced(
      [ancienne(1), ancienne(2), ancienne(3)],
      [nouvelle(1), makeCard({ id: 'c2', images: undefined })],
    );

    expect(gardees(images)).toEqual([
      'https://images.test/small/2.jpg',
      'https://images.test/normal/2.jpg',
      'https://images.test/small/3.jpg',
      'https://images.test/normal/3.jpg',
    ]);
  });

  it('compare aussi les images de chaque face d’une carte recto verso', async () => {
    const { images, removeReplaced } = setup(
      'https://images.test/small/recto.jpg',
      'https://images.test/normal/recto.jpg',
    );
    const face = (images: { small: string; normal: string }) => [
      { name: 'Recto', typeLine: 'Creature', images },
    ];
    const avant = makeCard({
      id: 'rv',
      images: undefined,
      faces: face({
        small: 'https://images.test/small/recto.jpg',
        normal: 'https://images.test/normal/recto.jpg',
      }),
    });
    const apres = makeCard({
      id: 'rv',
      images: undefined,
      faces: face({
        small: 'https://images.test/thumb/recto.webp',
        normal: 'https://images.test/grid/recto.webp',
      }),
    });

    await removeReplaced([avant], [apres]);

    expect(gardees(images)).toEqual([]);
  });
});
