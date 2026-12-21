import { describe, expect, it } from 'vitest';
import { progressLabel, progressStep } from './sealed-progress';

describe('fil d’Ariane de l’ouverture', () => {
  it('remplit les boosters déjà ouverts et met en évidence celui en cours', () => {
    const steps = Array.from({ length: 6 }, (_, i) => progressStep(i, 1, 6));
    expect(steps).toEqual(['ouvert', 'en-cours', 'a-ouvrir', 'a-ouvrir', 'a-ouvrir', 'a-ouvrir']);
    expect(progressStep(0, 0, 6)).toBe('en-cours');
    // Tous ouverts : plus aucun en cours.
    expect(progressStep(5, 6, 6)).toBe('ouvert');
  });

  it('se lit en une phrase claire, au singulier comme au pluriel', () => {
    expect(progressLabel(0, 6)).toBe('Aucun booster ouvert sur 6, le 1er en cours');
    expect(progressLabel(1, 6)).toBe('1 booster ouvert sur 6, le 2e en cours');
    expect(progressLabel(5, 6)).toBe('5 boosters ouverts sur 6, le 6e en cours');
    expect(progressLabel(6, 6)).toBe('6 boosters ouverts sur 6');
  });
});
