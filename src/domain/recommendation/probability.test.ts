import { describe, expect, it } from 'vitest';
import { allOf, atLeast, cardsSeenByTurn, castOnCurve, choose } from './probability';

// Valeurs de référence calculées à part, en Python (math.comb).
describe('probabilités de pioche', () => {
  it('calcule les coefficients binomiaux', () => {
    expect(choose(40, 7)).toBe(18643560);
    expect(choose(23, 7)).toBe(245157);
    expect(choose(5, 0)).toBe(1);
    expect(choose(5, 6)).toBe(0);
    expect(choose(5, -1)).toBe(0);
  });

  it('compte les cartes vues à chaque tour', () => {
    expect(cardsSeenByTurn(1)).toBe(7);
    expect(cardsSeenByTurn(3)).toBe(9);
    expect(cardsSeenByTurn(3, false)).toBe(10);
  });

  it('donne les chances d’avoir assez de terrains (17 sur 40)', () => {
    expect(atLeast(40, 17, 7, 1)).toBeCloseTo(0.98685, 4);
    expect(atLeast(40, 17, cardsSeenByTurn(2), 2)).toBeCloseTo(0.93943, 4);
    expect(atLeast(40, 17, cardsSeenByTurn(3), 3)).toBeCloseTo(0.84459, 4);
    expect(atLeast(40, 17, 7, 0)).toBe(1);
    expect(atLeast(40, 2, 7, 3)).toBe(0);
  });

  it('combine plusieurs conditions : deux couleurs et trois terrains au tour 3', () => {
    // 9 Plaines, 8 Îles, 23 sorts ; au moins 1 de chaque et 3 terrains en 9 cartes.
    const p = allOf(
      40,
      [
        { count: 9, need: 1 },
        { count: 8, need: 1 },
      ],
      9,
      3,
    );
    expect(p).toBeCloseTo(0.76213, 4);
  });

  it('mesure une carte exigeante : {B}{B} au tour 3 avec 8 Marais sur 17 terrains', () => {
    const p = allOf(
      40,
      [
        { count: 8, need: 2 },
        { count: 9, need: 0 },
      ],
      9,
      3,
    );
    expect(p).toBeCloseTo(0.56458, 4);
  });

  it('se réduit à la loi simple pour une seule catégorie', () => {
    expect(allOf(40, [{ count: 17, need: 3 }], 9)).toBeCloseTo(atLeast(40, 17, 9, 3), 10);
  });
});

describe('castOnCurve', () => {
  const profil = { deckSize: 40, lands: 17, sources: { B: 8, R: 9 } };

  it('retrouve le cas {B}{B} au tour 3', () => {
    expect(castOnCurve(profil, { B: 2 }, 3)).toBeCloseTo(0.56458, 4);
  });

  it('se ramène aux terrains seuls pour une carte incolore, et au tour 1 au minimum', () => {
    expect(castOnCurve(profil, {}, 3)).toBeCloseTo(atLeast(40, 17, 9, 3), 10);
    expect(castOnCurve(profil, {}, 0)).toBeCloseTo(atLeast(40, 17, 7, 1), 10);
  });

  it('mesure aussi une carte bon marché à un tour plus tardif', () => {
    // Une carte à 1 mana, au tour 3 : 1 terrain et 1 source noire parmi 9 cartes.
    expect(castOnCurve(profil, { B: 1 }, 1, 3)).toBeCloseTo(
      allOf(
        40,
        [
          { count: 8, need: 1 },
          { count: 9, need: 0 },
        ],
        9,
        1,
      ),
      10,
    );
  });

  it('baisse quand la couleur demandée a peu de sources', () => {
    const rare = { deckSize: 40, lands: 17, sources: { B: 3, R: 14 } };
    expect(castOnCurve(rare, { B: 1 }, 2)).toBeLessThan(castOnCurve(profil, { B: 1 }, 2));
  });
});
