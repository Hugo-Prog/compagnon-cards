import { describe, expect, it } from 'vitest';
import { hashSeed, seededRandom, shuffled } from './random';

describe('hasard à graine', () => {
  it('rejoue la même suite pour la même graine, et une autre pour une autre graine', () => {
    const a = seededRandom('avant-première');
    const b = seededRandom('avant-première');
    const c = seededRandom('autre');
    const suite = (r: () => number) => Array.from({ length: 5 }, r);
    const premiere = suite(a);
    expect(suite(b)).toEqual(premiere);
    expect(suite(c)).not.toEqual(premiere);
    expect(premiere.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('accepte une graine numérique et transforme un texte en entier stable', () => {
    expect(seededRandom(42)()).toBe(seededRandom(42)());
    expect(hashSeed('a')).toBe(hashSeed('a'));
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
  });

  it('mélange sans perdre ni dupliquer, et sans modifier l’original', () => {
    const cartes = Array.from({ length: 40 }, (_, i) => i);
    const melange = shuffled(cartes, seededRandom('x'));
    expect(melange).not.toEqual(cartes);
    expect([...melange].sort((x, y) => x - y)).toEqual(cartes);
    expect(cartes[0]).toBe(0);
  });

  it('répartit les nombres à peu près uniformément', () => {
    const r = seededRandom('uniforme');
    const cases = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const k = Math.floor(r() * 4);
      cases[k] = (cases[k] ?? 0) + 1;
    }
    for (const n of cases) expect(n).toBeGreaterThan(900);
  });
});
