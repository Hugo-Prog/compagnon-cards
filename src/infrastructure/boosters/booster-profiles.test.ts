import { describe, expect, it } from 'vitest';
import { boosterSize } from '../../domain/boosters/booster-profile';
import { bundledBoosterProfiles, parseBoosterProfile } from './booster-profiles';

const PROFIL = {
  set: 'tst',
  version: 1,
  source: 'https://exemple.test/fiche',
  slots: [
    {
      label: 'Communes',
      count: 6,
      options: [{ weight: 1, rarity: ['common'], filter: 'nonland' }],
    },
    {
      label: 'Rare ou mythique',
      count: 1,
      options: [
        { weight: 7, rarity: ['rare'] },
        { weight: 1, rarity: ['mythic'], foil: false, collectorNumbers: { from: 1, to: 271 } },
      ],
    },
    { label: 'Bonus', count: 1, options: [{ weight: 1, set: 'bon' }] },
  ],
};

describe('profils de boosters', () => {
  it('lit un profil valide', () => {
    const profil = parseBoosterProfile(PROFIL);
    expect(profil.set).toBe('tst');
    expect(boosterSize(profil)).toBe(8);
  });

  it('refuse un profil mal saisi', () => {
    const fautes = [
      { ...PROFIL, set: 'TST' },
      { ...PROFIL, version: 2 },
      { ...PROFIL, source: 'pas une adresse' },
      { ...PROFIL, slots: [] },
      { ...PROFIL, slots: [{ label: 'x', count: 0, options: [{ weight: 1 }] }] },
      { ...PROFIL, slots: [{ label: 'x', count: 1, options: [{ weight: 0 }] }] },
      {
        ...PROFIL,
        slots: [{ label: 'x', count: 1, options: [{ weight: 1, rarity: ['rarissime'] }] }],
      },
      {
        ...PROFIL,
        slots: [{ label: 'x', count: 1, options: [{ weight: 1, filter: 'artefact' }] }],
      },
      { ...PROFIL, slots: [{ label: 'x', count: 1, options: [] }] },
      // Clés mal orthographiées : refusées, pas ignorées.
      { ...PROFIL, slots: [{ label: 'x', count: 1, options: [{ weight: 1, rarty: ['mythic'] }] }] },
      { ...PROFIL, slots: [{ label: 'x', count: 1, nombre: 2, options: [{ weight: 1 }] }] },
      { ...PROFIL, extension: 'tst' },
      { ...PROFIL, source: 'http://exemple.test/fiche' },
      {
        ...PROFIL,
        slots: [
          { label: 'x', count: 1, options: [{ weight: 1, collectorNumbers: { from: 9, to: 2 } }] },
        ],
      },
    ];
    for (const faute of fautes) expect(() => parseBoosterProfile(faute)).toThrow();
  });

  it('range les profils par extension, et refuse un fichier mal nommé', () => {
    const profils = bundledBoosterProfiles({ '/booster-profiles/tst.json': PROFIL });
    expect([...profils.keys()]).toEqual(['tst']);
    expect(() => bundledBoosterProfiles({ '/booster-profiles/fdn.json': PROFIL })).toThrow(
      'le fichier doit s’appeler tst.json',
    );
  });

  it('valide tous les profils livrés avec l’appli', () => {
    // Une faute dans un fichier de booster-profiles/ casse ce test, donc la CI.
    expect(() => bundledBoosterProfiles()).not.toThrow();
  });
});
