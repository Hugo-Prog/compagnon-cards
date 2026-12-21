import { describe, expect, it, vi } from 'vitest';
import type { BoosterProfile } from '../../domain/boosters/booster-profile';
import { makeCard } from '../../test/fixtures';
import { MAX_BOOSTERS, createOpenSealed, profileExtraSets } from './open-sealed';

/** Profil fictif : une rare, deux communes, une carte de la feuille bonus « bon ». */
const profil: BoosterProfile = {
  set: 'tst',
  version: 1,
  source: 'https://exemple.test/composition',
  slots: [
    {
      label: 'Rare',
      count: 1,
      options: [
        { weight: 1, rarity: ['rare'] },
        { weight: 1, rarity: ['mythic'] },
      ],
    },
    { label: 'Communes', count: 2, options: [{ weight: 1, rarity: ['common'] }] },
    { label: 'Feuille bonus', count: 1, options: [{ weight: 1, set: 'bon' }] },
  ],
};
const cartes = [
  makeCard({ id: 'r1', set: 'tst', collectorNumber: '1', rarity: 'rare', booster: true }),
  makeCard({ id: 'c1', set: 'tst', collectorNumber: '2', rarity: 'common', booster: true }),
  makeCard({ id: 'c2', set: 'tst', collectorNumber: '3', rarity: 'common', booster: true }),
  makeCard({ id: 'c3', set: 'tst', collectorNumber: '4', rarity: 'common', booster: true }),
];
const bonus = [
  makeCard({ id: 'b1', set: 'bon', collectorNumber: '1', rarity: 'uncommon', booster: true }),
];

function ouvrir(profiles: Record<string, BoosterProfile> = { tst: profil }) {
  const loadCards = vi.fn((code: string) => Promise.resolve(code === 'bon' ? bonus : cartes));
  const open = createOpenSealed({
    profileOf: (code) => profiles[code],
    loadCards,
    newSeed: () => 'graine-neuve',
  });
  return { open, loadCards };
}

describe('ouverture de boosters simulés', () => {
  it('ouvre six boosters par défaut, avec les extensions que cite le profil', async () => {
    const { open, loadCards } = ouvrir();
    const result = await open('TST');
    expect(result.kind).toBe('opened');
    if (result.kind !== 'opened') return;
    const { opening } = result;
    expect(opening.boosters).toHaveLength(6);
    for (const booster of opening.boosters) expect(booster).toHaveLength(4);
    expect(opening.seed).toBe('graine-neuve');
    expect(opening.extraSets).toEqual(['bon']);
    expect(loadCards).toHaveBeenCalledWith('tst');
    expect(loadCards).toHaveBeenCalledWith('bon');
    // Le lot compte toutes les cartes ouvertes.
    expect(opening.entries.reduce((n, e) => n + e.qty, 0)).toBe(24);
    // Aucune mythique dans l'extension : la possibilité est signalée, jamais tirée.
    expect(opening.empty.map((e) => e.option.rarity)).toEqual([['mythic']]);
    expect(opening.source).toBe('https://exemple.test/composition');
  });

  it('rejoue la même ouverture avec la même graine, et borne le nombre de boosters', async () => {
    const { open } = ouvrir();
    const a = await open('tst', { seed: 'soirée', count: 2 });
    const b = await open('tst', { seed: 'soirée', count: 2 });
    expect(a).toEqual(b);
    const trop = await open('tst', { seed: 'x', count: 999 });
    expect(trop.kind === 'opened' && trop.opening.boosters.length).toBe(MAX_BOOSTERS);
  });

  it('ne simule rien pour une extension sans profil', async () => {
    const { open, loadCards } = ouvrir({});
    expect(await open('zzz')).toEqual({ kind: 'no-profile' });
    expect(loadCards).not.toHaveBeenCalled();
  });

  it('liste chaque extension citée une fois, hors celle du profil', () => {
    expect(
      profileExtraSets({
        ...profil,
        slots: [
          {
            label: 'A',
            count: 1,
            options: [
              { weight: 1, set: 'BON' },
              { weight: 1, set: 'tst' },
            ],
          },
          {
            label: 'B',
            count: 1,
            options: [
              { weight: 1, set: 'bon' },
              { weight: 1, set: 'inv' },
            ],
          },
        ],
      }),
    ).toEqual(['bon', 'inv']);
  });
});
