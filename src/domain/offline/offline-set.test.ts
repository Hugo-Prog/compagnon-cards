import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  ESTIMATED_IMAGE_BYTES,
  estimateOfflineBytes,
  offlineImagesOf,
  totalOfflineBytes,
} from './offline-set';

const images = (name: string) => ({
  small: `https://images.test/small/${name}.jpg`,
  normal: `https://images.test/normal/${name}.jpg`,
  artCrop: `https://images.test/art/${name}.jpg`,
});

describe('offlineImagesOf', () => {
  it('garde les images small et normal de chaque carte, jamais art_crop', () => {
    const cards = [
      makeCard({ id: 'a', images: images('a') }),
      makeCard({ id: 'b', images: images('b') }),
    ];
    expect(offlineImagesOf(cards)).toEqual([
      { url: 'https://images.test/small/a.jpg', kind: 'small' },
      { url: 'https://images.test/normal/a.jpg', kind: 'normal' },
      { url: 'https://images.test/small/b.jpg', kind: 'small' },
      { url: 'https://images.test/normal/b.jpg', kind: 'normal' },
    ]);
  });

  it('prend les images de chaque face d’une carte recto verso', () => {
    const card = makeCard({
      images: undefined,
      faces: [
        { name: 'Recto', typeLine: 'Creature', images: images('recto') },
        { name: 'Verso', typeLine: 'Creature', images: images('verso') },
      ],
    });
    expect(offlineImagesOf([card]).map((i) => i.url)).toEqual([
      'https://images.test/small/recto.jpg',
      'https://images.test/normal/recto.jpg',
      'https://images.test/small/verso.jpg',
      'https://images.test/normal/verso.jpg',
    ]);
  });

  it('ignore les cartes sans image et les doublons', () => {
    const cards = [
      makeCard({ id: 'a', images: images('a') }),
      makeCard({ id: 'a-bis', images: images('a') }),
      makeCard({ id: 'sans', images: undefined }),
    ];
    expect(offlineImagesOf(cards)).toHaveLength(2);
  });

  it('garde aussi le dos des cartes, une seule fois pour toute l’extension', () => {
    const dos = 'https://backs.test/large/d/o/dos.jpg';
    const cards = [
      makeCard({ id: 'a', images: images('a'), backImage: dos }),
      makeCard({ id: 'b', images: images('b'), backImage: dos }),
    ];
    const gardees = offlineImagesOf(cards);
    expect(gardees.filter((i) => i.kind === 'back')).toEqual([{ url: dos, kind: 'back' }]);
    expect(gardees).toHaveLength(5);
  });
});

describe('estimateOfflineBytes', () => {
  it('additionne le poids moyen de chaque image', () => {
    const cards = [
      makeCard({ id: 'a', images: images('a') }),
      makeCard({ id: 'b', images: images('b') }),
    ];
    expect(estimateOfflineBytes(cards)).toBe(
      2 * (ESTIMATED_IMAGE_BYTES.small + ESTIMATED_IMAGE_BYTES.normal),
    );
  });

  it('prévoit 25 à 40 Mo pour une extension de 300 cartes', () => {
    const cards = Array.from({ length: 300 }, (_, i) =>
      makeCard({ id: `c${String(i)}`, images: images(String(i)) }),
    );
    const megaOctets = estimateOfflineBytes(cards) / 1_000_000;
    expect(megaOctets).toBeGreaterThanOrEqual(25);
    expect(megaOctets).toBeLessThanOrEqual(40);
  });
});

describe('totalOfflineBytes', () => {
  it('additionne la place des extensions', () => {
    expect(totalOfflineBytes([{ bytes: 10 }, { bytes: 32 }])).toBe(42);
    expect(totalOfflineBytes([])).toBe(0);
  });
});
