import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  currentGalleryScreen,
  galleryImage,
  galleryImageSize,
  type GalleryScreen,
} from './gallery-image';

const ordinateur = (density = 1): GalleryScreen => ({ grid: true, density, online: true });
const telephone = (density = 2.625): GalleryScreen => ({ grid: false, density, online: true });
const tailles = (screen: GalleryScreen) =>
  [0, 1, 2, 3, 4, 5, 6].map((cran) => galleryImageSize(cran, screen));

describe('image d’une tuile de la galerie', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('garde la petite image aux petits crans, quel que soit l’écran', () => {
    for (const screen of [ordinateur(), ordinateur(3), telephone(), telephone(1)]) {
      expect(galleryImageSize(0, screen)).toBe('small');
      expect(galleryImageSize(1, screen)).toBe('small');
    }
  });

  it('passe à la grande image aux crans 5 et 6 sur un écran ordinaire', () => {
    // Écran 2K de densité 1 : des cartes de 304 px (cran 4) tiennent dans l'image normale (488).
    expect(tailles(ordinateur())).toEqual([
      'small',
      'small',
      'normal',
      'normal',
      'normal',
      'large',
      'large',
    ]);
  });

  it('passe plus tôt à la grande image sur un écran dense', () => {
    expect(tailles(ordinateur(1.25))[4]).toBe('normal');
    expect(tailles(ordinateur(1.5))).toEqual([
      'small',
      'small',
      'normal',
      'normal',
      'large',
      'large',
      'large',
    ]);
    expect(tailles(ordinateur(2))).toEqual([
      'small',
      'small',
      'normal',
      'large',
      'large',
      'large',
      'large',
    ]);
  });

  it('ne change rien sur téléphone, sauf à une carte par rangée sur un écran dense', () => {
    expect(tailles(telephone()).slice(0, 5)).toEqual([
      'small',
      'small',
      'normal',
      'normal',
      'large',
    ]);
    expect(galleryImageSize(4, telephone(1))).toBe('normal');
    // Un cran 5 ou 6 n'arrive pas jusqu'à un téléphone ; s'il arrivait, il vaudrait le cran 4.
    expect(galleryImageSize(6, telephone())).toBe('large');
  });

  it('ne demande pas la grande image hors ligne : elle n’y est pas gardée', () => {
    const horsLigne = { ...ordinateur(2), online: false };
    expect(tailles(horsLigne)).toEqual([
      'small',
      'small',
      'normal',
      'normal',
      'normal',
      'normal',
      'normal',
    ]);
    expect(galleryImageSize(4, { ...telephone(), online: false })).toBe('normal');
  });

  it('donne l’adresse de la taille choisie, et la normale à défaut de grande', () => {
    const images = { small: 'petite', normal: 'normale', large: 'grande', artCrop: 'illustration' };
    expect(galleryImage(images, 'small')).toBe('petite');
    expect(galleryImage(images, 'normal')).toBe('normale');
    expect(galleryImage(images, 'large')).toBe('grande');
    // Une carte gardée en cache avant que l'appli ne connaisse la grande image.
    const ancienne = { small: 'petite', normal: 'normale', artCrop: 'illustration' };
    expect(galleryImage(ancienne, 'large')).toBe('normale');
  });

  it('lit l’écran de l’appareil : grille, densité, réseau', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(min-width: 48rem)' }));
    vi.stubGlobal('devicePixelRatio', 2);
    expect(currentGalleryScreen()).toEqual({ grid: true, density: 2, online: true });

    vi.stubGlobal('matchMedia', undefined);
    vi.stubGlobal('devicePixelRatio', undefined);
    vi.stubGlobal('navigator', { onLine: false });
    expect(currentGalleryScreen()).toEqual({ grid: false, density: 1, online: false });
  });
});
