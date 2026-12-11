import { describe, expect, it } from 'vitest';
import { NO_COLORS } from '../deck/mana-base';
import { atLeast } from './probability';
import { canPay, simulate, type SimCard } from './simulation';

const land = (
  color: 'W' | 'U' | 'B' | 'R' | 'G',
  ...more: ('W' | 'U' | 'B' | 'R' | 'G')[]
): SimCard => ({
  kind: 'land',
  cmc: 0,
  pips: NO_COLORS,
  produces: [color, ...more],
});
const spell = (cmc: number, pips: Partial<typeof NO_COLORS> = {}): SimCard => ({
  kind: 'creature',
  cmc,
  pips: { ...NO_COLORS, ...pips },
  produces: [],
});

/** Deck de 40 cartes : `lands` terrains moitié rouges, moitié verts, et une courbe régulière. */
function deck(lands: number): SimCard[] {
  const result: SimCard[] = [];
  for (let i = 0; i < lands; i++) result.push(land(i % 2 === 0 ? 'R' : 'G'));
  for (let i = 0; i < 40 - lands; i++) result.push(spell((i % 5) + 1, { R: 1 }));
  return result;
}

describe('canPay', () => {
  it('vérifie le total et chaque couleur demandée', () => {
    expect(canPay(spell(2, { B: 2 }), [land('B'), land('B')])).toBe(true);
    expect(canPay(spell(2, { B: 2 }), [land('B'), land('R')])).toBe(false);
    expect(canPay(spell(3), [land('B'), land('R')])).toBe(false);
  });

  it('utilise au mieux un terrain bicolore', () => {
    // Le terrain W/U doit servir au bleu, la Plaine au blanc.
    expect(canPay(spell(2, { W: 1, U: 1 }), [land('W', 'U'), land('W')])).toBe(true);
    expect(canPay(spell(2, { W: 1, U: 1 }), [land('W'), land('W')])).toBe(false);
  });
});

describe('simulate', () => {
  it('rejoue exactement la même série pour la même graine', () => {
    expect(simulate(deck(17), 'graine', 200)).toEqual(simulate(deck(17), 'graine', 200));
  });

  it('garde environ 88 % des mains de 7 avec 17 terrains, comme le calcul exact', () => {
    const r = simulate(deck(17), 'garde', 3000);
    // Exact : P(2 à 5 terrains parmi 7) = 0,8785.
    const exact = atLeast(40, 17, 7, 2) - atLeast(40, 17, 7, 6);
    expect(Math.abs(r.keepRate - exact)).toBeLessThan(0.02);
    expect(r.averageHandSize).toBeGreaterThan(6.7);
    expect(r.twoDropOnTurnTwo).toBeGreaterThan(0.3);
    expect(r.manaSpentByTurnFour).toBeGreaterThan(4);
  });

  it('mesure le manque de terrains d’un deck à 12 terrains et l’excès d’un deck à 22', () => {
    const peu = simulate(deck(12), 'peu', 1500);
    const normal = simulate(deck(17), 'peu', 1500);
    const trop = simulate(deck(22), 'peu', 1500);
    expect(peu.screwRate).toBeGreaterThan(normal.screwRate);
    expect(peu.keepRate).toBeLessThan(normal.keepRate);
    expect(trop.floodRate).toBeGreaterThan(normal.floodRate);
    expect(trop.screwRate).toBeLessThan(normal.screwRate);
  });

  it('ne descend pas sous 5 cartes, même sans aucun terrain', () => {
    const r = simulate(
      Array.from({ length: 40 }, () => spell(2)),
      'sans-terrain',
      50,
    );
    expect(r.keepRate).toBe(0);
    expect(r.averageHandSize).toBe(5);
    expect(r.screwRate).toBe(1);
  });

  it('renvoie des zéros sans partie', () => {
    expect(simulate(deck(17), 'vide', 0).keepRate).toBe(0);
  });
});
