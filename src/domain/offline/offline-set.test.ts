import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  ESTIMATED_IMAGE_BYTES,
  OFFLINE_IMAGE_FORMAT,
  estimateOfflineBytes,
  needsRedownload,
  offlineImagesOf,
  totalOfflineBytes,
} from './offline-set';

const images = (name: string) => ({
  small: `https://images.test/thumb/${name}.webp`,
  normal: `https://images.test/grid/${name}.webp`,
  artCrop: `https://images.test/art/${name}.webp`,
});

describe('offlineImagesOf', () => {
  it('garde la vignette et la carte de chaque carte, jamais l’illustration seule', () => {
    const cards = [
      makeCard({ id: 'a', images: images('a') }),
      makeCard({ id: 'b', images: images('b') }),
    ];
    expect(offlineImagesOf(cards)).toEqual([
      { url: 'https://images.test/thumb/a.webp', kind: 'small' },
      { url: 'https://images.test/grid/a.webp', kind: 'normal' },
      { url: 'https://images.test/thumb/b.webp', kind: 'small' },
      { url: 'https://images.test/grid/b.webp', kind: 'normal' },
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
      'https://images.test/thumb/recto.webp',
      'https://images.test/grid/recto.webp',
      'https://images.test/thumb/verso.webp',
      'https://images.test/grid/verso.webp',
    ]);
  });

  it('ne garde que la face avant d’une carte d’art, dont le verso ne se montre jamais', () => {
    const card = makeCard({
      layout: 'art_series',
      images: undefined,
      faces: [
        { name: 'Poneys', typeLine: 'Card', images: images('poneys') },
        { name: 'Poneys', typeLine: 'Card', images: images('verso-indisponible') },
      ],
    });
    expect(offlineImagesOf([card]).map((i) => i.url)).toEqual([
      'https://images.test/thumb/poneys.webp',
      'https://images.test/grid/poneys.webp',
    ]);
  });

  it('garde le vrai verso d’une carte d’art, qui se retourne dans sa fiche', () => {
    // Deux faces de noms différents : le verso est une vraie face imprimée.
    const card = makeCard({
      layout: 'art_series',
      images: undefined,
      faces: [
        { name: 'Guetteur des brumes', typeLine: 'Card', images: images('guetteur') },
        { name: 'Guetteur', typeLine: 'Card', images: images('fiche-du-guetteur') },
      ],
    });
    expect(offlineImagesOf([card]).map((i) => i.url)).toEqual([
      'https://images.test/thumb/guetteur.webp',
      'https://images.test/grid/guetteur.webp',
      'https://images.test/thumb/fiche-du-guetteur.webp',
      'https://images.test/grid/fiche-du-guetteur.webp',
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

  it('prévoit 15 à 25 Mo d’images WebP pour une extension de 300 cartes', () => {
    const cards = Array.from({ length: 300 }, (_, i) =>
      makeCard({ id: `c${String(i)}`, images: images(String(i)) }),
    );
    const megaOctets = estimateOfflineBytes(cards) / 1_000_000;
    expect(megaOctets).toBeGreaterThanOrEqual(15);
    expect(megaOctets).toBeLessThanOrEqual(25);
  });
});

describe('needsRedownload', () => {
  it('une extension gardée avant les images WebP n’a pas de version : à retélécharger', () => {
    expect(needsRedownload({})).toBe(true);
    expect(needsRedownload({ imageFormat: undefined })).toBe(true);
    expect(needsRedownload({ imageFormat: 1 })).toBe(true);
  });

  it('une extension gardée à la version courante est complète', () => {
    expect(needsRedownload({ imageFormat: OFFLINE_IMAGE_FORMAT })).toBe(false);
  });
});

describe('totalOfflineBytes', () => {
  it('additionne la place des extensions', () => {
    expect(totalOfflineBytes([{ bytes: 10 }, { bytes: 32 }])).toBe(42);
    expect(totalOfflineBytes([])).toBe(0);
  });
});
