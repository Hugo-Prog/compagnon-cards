import { beforeEach, describe, expect, it } from 'vitest';
import type { SealedOpening } from '../../application/boosters/open-sealed';
import {
  forgetOpened,
  forgetSealedSessions,
  markOpened,
  openedBoosters,
  rememberedOpening,
  rememberOpening,
} from './sealed-session';

const ouverture = (seed: string): SealedOpening => ({
  setCode: 'tst',
  seed,
  boosters: [],
  entries: [],
  extraSets: [],
  empty: [],
  source: 'https://exemple.test/source',
});

beforeEach(() => {
  forgetSealedSessions();
});

describe('scellés gardés le temps de la visite', () => {
  it('garde l’ouverture d’un scellé qui commence', () => {
    expect(rememberedOpening('lot-1')).toBeUndefined();
    rememberOpening('lot-1', ouverture('a'));
    expect(rememberedOpening('lot-1')?.seed).toBe('a');
  });

  it('retient les boosters ouverts, lot par lot', () => {
    expect(openedBoosters('lot-1').size).toBe(0);
    markOpened('lot-1', 0);
    expect([...markOpened('lot-1', 3)]).toEqual([0, 3]);
    expect(openedBoosters('lot-2').size).toBe(0);
  });

  it('oublie les plus anciens scellés au-delà de quatre', () => {
    for (const id of ['lot-1', 'lot-2', 'lot-3', 'lot-4', 'lot-5']) {
      rememberOpening(id, ouverture(id));
      markOpened(id, 1);
    }
    expect(rememberedOpening('lot-1')).toBeUndefined();
    expect(openedBoosters('lot-1').size).toBe(0);
    expect(rememberedOpening('lot-5')?.seed).toBe('lot-5');
    expect(openedBoosters('lot-2').has(1)).toBe(true);
  });

  it('oublie les boosters ouverts d’un lot quand on rejoue son ouverture', () => {
    markOpened('lot-1', 0);
    markOpened('lot-2', 3);
    forgetOpened('lot-1');
    expect(openedBoosters('lot-1').size).toBe(0);
    expect([...openedBoosters('lot-2')]).toEqual([3]);
  });
});
