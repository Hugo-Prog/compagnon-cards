import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { checkDeck } from './deck-checks';
import { basicLandLabel, deckToText } from './deck';
import { NO_COLORS } from './mana-base';

describe('deck', () => {
  it('nomme les terrains de base au singulier et au pluriel', () => {
    expect(basicLandLabel('R', 9)).toBe('9 Montagnes');
    expect(basicLandLabel('W', 1)).toBe('1 Plaine');
    expect(basicLandLabel('B', 3)).toBe('3 Marais');
  });

  it('écrit la liste texte, terrains de base à la fin', () => {
    const card = makeCard({ name: 'Bear', printedName: 'Ours' });
    expect(deckToText([{ card, qty: 2 }], { ...NO_COLORS, G: 8, R: 9 })).toBe(
      '2 Ours\n9 Montagne\n8 Forêt',
    );
  });
});

describe('checkDeck', () => {
  const good = {
    total: 40,
    mainColors: 2,
    creatures: 16,
    curve: [0, 2, 6, 5, 4, 2, 1],
    averageCmc: 3,
  };

  it('valide un deck dans les repères', () => {
    expect(checkDeck(good)).toEqual([
      { level: 'ok', message: 'Le deck respecte les repères de construction.' },
    ]);
  });

  it('signale moins de 40 cartes, trop de couleurs, une courbe haute et les créatures', () => {
    const checks = checkDeck({
      total: 38,
      mainColors: 3,
      creatures: 11,
      curve: [0, 0, 3, 4, 5, 4, 3],
      averageCmc: 3.6,
    });
    expect(checks.map((c) => c.level)).toEqual(['error', 'warning', 'warning', 'warning']);
    expect(checks[0]?.message).toBe('Le deck a 38 cartes : il en faut au moins 40.');
    expect(checks[2]?.message).toBe('Courbe haute : 7 cartes à 5 manas ou plus, coût moyen 3,6.');
    expect(checks[3]?.message).toBe('11 créatures : le repère est de 15 à 17.');
  });
});
