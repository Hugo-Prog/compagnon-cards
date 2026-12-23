import { describe, expect, it } from 'vitest';
import { boosterSize } from '../../domain/boosters/booster-profile';
import { bundledBoosterProfiles, parseBoosterProfile } from './booster-profiles';

const PROFIL = {
  set: 'tst',
  version: 1,
  source: 'https://exemple.test/fiche',
  notes: 'Taux des variantes estimés au prorata du nombre de cartes.',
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
        { weight: 7, rarity: ['rare'], printing: 'main' },
        { weight: 1, rarity: ['mythic'], foil: false, collectorNumbers: { from: 1, to: 271 } },
        { weight: 0.3, rarity: ['rare', 'mythic'], printing: 'variant', border: 'borderless' },
      ],
    },
    {
      label: 'Terrain',
      count: 1,
      options: [
        { weight: 3, filter: 'basic-land', fullArt: false, border: 'bordered' },
        { weight: 1, filter: 'basic-land', fullArt: true, foil: true },
      ],
    },
    { label: 'Bonus', count: 1, options: [{ weight: 1, set: 'bon' }] },
  ],
};

describe('profils de boosters', () => {
  it('lit un profil valide', () => {
    const profil = parseBoosterProfile(PROFIL);
    expect(profil.set).toBe('tst');
    expect(boosterSize(profil)).toBe(9);
    expect(profil.notes).toMatch(/prorata/);
    expect(profil.slots[2]?.options[1]).toEqual({
      weight: 1,
      filter: 'basic-land',
      fullArt: true,
      foil: true,
    });
    expect(profil.slots[1]?.options.map((o) => o.printing)).toEqual(['main', undefined, 'variant']);
    // Les champs facultatifs peuvent manquer.
    expect(parseBoosterProfile({ ...PROFIL, notes: undefined }).notes).toBeUndefined();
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

  it('refuse une bordure, une impression, une illustration ou des notes mal saisies', () => {
    const option = (extra: Record<string, unknown>) => ({
      ...PROFIL,
      slots: [{ label: 'x', count: 1, options: [{ weight: 1, ...extra }] }],
    });
    const fautes = [
      // Valeurs refusées.
      option({ border: 'sans-bordure' }),
      option({ border: 'black' }),
      option({ border: true }),
      option({ printing: 'principale' }),
      option({ printing: 'Main' }),
      option({ printing: 'borderless' }),
      option({ printing: true }),
      option({ printing: ['main'] }),
      option({ fullArt: 'oui' }),
      option({ fullArt: 1 }),
      { ...PROFIL, notes: 12 },
      { ...PROFIL, notes: '   ' },
      { ...PROFIL, notes: ['une', 'liste'] },
      // Clés mal orthographiées : refusées, pas ignorées.
      option({ borders: 'borderless' }),
      option({ bordure: 'borderless' }),
      option({ printings: 'main' }),
      option({ impression: 'variant' }),
      option({ fullart: true }),
      option({ full_art: true }),
      { ...PROFIL, note: 'au singulier' },
    ];
    for (const faute of fautes) expect(() => parseBoosterProfile(faute)).toThrow();
  });

  it('lit un effet de cadre, et le refuse mal saisi', () => {
    const option = (extra: Record<string, unknown>) => ({
      ...PROFIL,
      slots: [{ label: 'x', count: 1, options: [{ weight: 1, ...extra }] }],
    });
    const lu = parseBoosterProfile(option({ printing: 'variant', frameEffect: 'showcase' }));
    expect(lu.slots[0]?.options[0]).toEqual({
      weight: 1,
      printing: 'variant',
      frameEffect: 'showcase',
    });
    const fautes = [
      option({ frameEffect: 'Showcase' }),
      option({ frameEffect: 'extended art' }),
      option({ frameEffect: '' }),
      option({ frameEffect: ['showcase'] }),
      option({ frameEffect: true }),
      // Clés mal orthographiées : refusées, pas ignorées.
      option({ frameEffects: 'showcase' }),
      option({ frame_effect: 'showcase' }),
      option({ effet: 'showcase' }),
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
