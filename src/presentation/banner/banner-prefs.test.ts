import { describe, expect, it } from 'vitest';
import { defaultBannerPrefs, parseBannerPrefs } from './banner-prefs';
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
      },
      msh: {
        source: 'emblematic',
        display: 'scroll',
        seed: 0.2,
        style: null,
        logo: null,
        speed: 'normale',
        card: null,
      },
      fin: {
        source: 'image',
        display: 'one',
        seed: 0.1,
        style: 'menu',
        logo: null,
        speed: 'normale',
        card: null,
      },
    });
    expect(parseBannerPrefs(null)).toEqual({});
    expect(parseBannerPrefs('{abîmé')).toEqual({});
    expect(parseBannerPrefs(JSON.stringify({ schemaVersion: 2, sets: {} }))).toEqual({});
  });

  it('part des favorites, une illustration à la fois, le titre écrit', () => {
    // L'ancienne source « représentatives » est devenue « Mes favorites ».
    expect(
      parseBannerPrefs(
        JSON.stringify({
          schemaVersion: 1,
          sets: { hob: { source: 'representatives', seed: 0.5 } },
        }),
      ).hob?.source,
    ).toBe('favorites');
    expect(defaultBannerPrefs(0.3)).toEqual({
      source: 'favorites',
      display: 'one',
      seed: 0.3,
      style: null,
      logo: null,
      speed: 'normale',
      card: null,
    });
  });

  it('relit la liste des logos, sans doublon ni identifiant abîmé', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: { hob: ['abcd', 'abcd', 'x', 'efgh1'], fin: 'pas une liste', trk: [] },
    });
    expect(parseLogoIndex(raw)).toEqual({ hob: ['abcd', 'efgh1'] });
    expect(parseLogoIndex('{')).toEqual({});
  });
});
