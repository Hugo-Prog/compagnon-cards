import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_FRAME,
  defaultBannerPrefs,
  LEGACY_BANNER_FRAME,
  parseBannerPrefs,
  parseImageFrame,
} from './banner-prefs';
import { parseLogoIndex } from './use-set-logos';

describe('réglages des bandeaux', () => {
  it('relit des réglages valides et ignore les abîmés', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: {
        hob: {
          source: 'lands',
          display: 'scroll',
          seed: 0.5,
          style: null,
          logo: 'abc123',
          speed: 'rapide',
        },
        // Ancien nom du réglage (avant le défilement pour toutes les sources).
        msh: { source: 'emblematic', lands: 'scroll', seed: 0.2, style: null, logo: null },
        fin: { source: 'image', display: 'n’importe', seed: 0.1, style: 'menu', logo: '' },
        BAD: { source: 'lands', seed: 0.5 },
        trk: { source: 'inconnue', seed: 0.5 },
        spm: { source: 'lands', seed: 2 },
      },
    });
    expect(parseBannerPrefs(raw)).toEqual({
      hob: {
        source: 'lands',
        display: 'scroll',
        seed: 0.5,
        style: null,
        logo: 'abc123',
        speed: 'rapide',
        card: null,
        // Des réglages d'avant le cadrage : l'image couvrait le bandeau.
        image: LEGACY_BANNER_FRAME,
      },
      msh: {
        source: 'emblematic',
        display: 'scroll',
        seed: 0.2,
        style: null,
        logo: null,
        speed: 'normale',
        card: null,
        image: LEGACY_BANNER_FRAME,
      },
      fin: {
        source: 'image',
        display: 'one',
        seed: 0.1,
        style: 'menu',
        logo: null,
        speed: 'normale',
        card: null,
        image: LEGACY_BANNER_FRAME,
      },
    });
    expect(parseBannerPrefs(null)).toEqual({});
    expect(parseBannerPrefs('{abîmé')).toEqual({});
    expect(parseBannerPrefs(JSON.stringify({ schemaVersion: 2, sets: {} }))).toEqual({});
  });

  it('part des cartes marquantes, une illustration à la fois, le titre écrit', () => {
    // L'ancienne source « représentatives » est devenue « Mes favorites ».
    expect(
      parseBannerPrefs(
        JSON.stringify({
          schemaVersion: 1,
          sets: { hob: { source: 'representatives', seed: 0.5 } },
        }),
      ).hob?.source,
    ).toBe('favorites');
    // Un nouvel utilisateur voit d'abord les cartes marquantes de l'extension.
    expect(defaultBannerPrefs(0.3)).toEqual({
      source: 'emblematic',
      display: 'one',
      seed: 0.3,
      style: null,
      logo: null,
      speed: 'normale',
      card: null,
      image: DEFAULT_IMAGE_FRAME,
    });
  });

  it('garde les favorites déjà choisies malgré le nouveau défaut', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: { spm: { source: 'favorites', seed: 0.4 } },
    });
    expect(parseBannerPrefs(raw).spm?.source).toBe('favorites');
  });

  it('relit la liste des logos, sans doublon ni identifiant abîmé', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: { hob: ['abcd', 'abcd', 'x', 'efgh1'], fin: 'pas une liste', trk: [] },
    });
    expect(parseLogoIndex(raw)).toEqual({ hob: ['abcd', 'efgh1'] });
    expect(parseLogoIndex('{')).toEqual({});
  });

  it('relit le cadrage de « Mon image », bornes comprises', () => {
    expect(parseImageFrame({ format: 'ecran', fit: 'remplir', x: 120, y: -4, zoom: 9 })).toEqual({
      format: 'ecran',
      fit: 'remplir',
      x: 100,
      y: 0,
      zoom: 3,
      trim: false,
      name: null,
    });
    expect(parseImageFrame('abîmé')).toEqual(DEFAULT_IMAGE_FRAME);
  });

  it('relit un cadrage gardé avant le rognage des bords et le nom de l’image', () => {
    // Des réglages d'avant : ni « trim » ni « name ». Rien n'est rogné, le nom est inconnu.
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: {
        hob: {
          source: 'image',
          display: 'single',
          seed: 0.5,
          style: null,
          logo: null,
          image: { format: 'ecran', fit: 'entiere', x: 100, y: 50, zoom: 1.4 },
        },
      },
    });
    expect(parseBannerPrefs(raw).hob?.image).toEqual({
      format: 'ecran',
      fit: 'entiere',
      x: 100,
      y: 50,
      zoom: 1.4,
      trim: false,
      name: null,
    });
    expect(DEFAULT_IMAGE_FRAME).toMatchObject({ trim: false, name: null });
  });

  it('relit le rognage et le nom de l’image, et écarte un nom abîmé', () => {
    const base = { format: 'bandeau', fit: 'remplir', x: 50, y: 50, zoom: 1 };
    expect(parseImageFrame({ ...base, trim: true, name: 'gandalf.jpg' })).toMatchObject({
      trim: true,
      name: 'gandalf.jpg',
    });
    expect(parseImageFrame({ ...base, trim: 'oui', name: 12 })).toMatchObject({
      trim: false,
      name: null,
    });
    expect(parseImageFrame({ ...base, trim: false, name: '' }).name).toBeNull();
    expect(parseImageFrame({ ...base, trim: false, name: 'x'.repeat(300) }).name).toHaveLength(120);
  });

  it('garde leur aspect aux images recadrées par l’ancienne fenêtre, à la taille du bandeau', () => {
    // Avant « Cadrer mon image », l'image du bandeau était recadrée à sa taille et le couvrait
    // (calée à 50 % / 30 %) ; son cadrage gardé (sans « trim ») ne servait qu'à « Tout l'écran ».
    const ancienne = {
      format: 'bandeau',
      fit: 'remplir',
      x: 50,
      y: 30,
      zoom: 1,
      trim: false,
      name: null,
    };
    expect(LEGACY_BANNER_FRAME).toEqual(ancienne);
    // Le défaut d'alors (entière, à droite) et un cadrage réglé pour « Tout l'écran » puis laissé :
    // dans le bandeau, ni l'un ni l'autre n'agissait.
    expect(parseImageFrame({ format: 'bandeau', fit: 'entiere', x: 100, y: 50, zoom: 1 })).toEqual(
      ancienne,
    );
    expect(parseImageFrame({ format: 'bandeau', fit: 'entiere', x: 20, y: 80, zoom: 2.5 })).toEqual(
      ancienne,
    );
    // Des réglages encore plus anciens, sans cadrage du tout.
    expect(parseImageFrame(undefined)).toEqual(ancienne);
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: {
        hob: { source: 'image', display: 'one', seed: 0.5, style: null, logo: null },
        trk: {
          source: 'image',
          display: 'one',
          seed: 0.5,
          image: { format: 'bandeau', fit: 'entiere', x: 100, y: 50, zoom: 1 },
        },
      },
    });
    expect(parseBannerPrefs(raw).hob?.image).toEqual(ancienne);
    expect(parseBannerPrefs(raw).trk?.image).toEqual(ancienne);
    // « Tout l'écran » gardait déjà son cadrage : il ne change pas.
    expect(parseImageFrame({ format: 'ecran', fit: 'entiere', x: 100, y: 50, zoom: 1 })).toEqual({
      format: 'ecran',
      fit: 'entiere',
      x: 100,
      y: 50,
      zoom: 1,
      trim: false,
      name: null,
    });
    // Un cadrage enregistré par la nouvelle fenêtre (il porte « trim ») est relu tel quel.
    expect(
      parseImageFrame({ format: 'bandeau', fit: 'entiere', x: 100, y: 50, zoom: 1, trim: false }),
    ).toEqual(DEFAULT_IMAGE_FRAME);
  });
});
