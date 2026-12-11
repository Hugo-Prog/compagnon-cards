import { describe, expect, it } from 'vitest';
import { NO_COLORS, splitBasicLands } from './mana-base';

const total = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0);

describe('splitBasicLands', () => {
  it('répartit 17 terrains au prorata des symboles', () => {
    const r = splitBasicLands({ ...NO_COLORS, R: 12, G: 8 });
    expect(r).toEqual({ ...NO_COLORS, R: 10, G: 7 });
    expect(total(r)).toBe(17);
  });

  it('garde au moins un terrain pour une couleur légère', () => {
    const r = splitBasicLands({ ...NO_COLORS, W: 20, U: 10, B: 1 });
    expect(r.B).toBe(1);
    expect(total(r)).toBe(17);
  });

  it('accepte un autre nombre de terrains', () => {
    expect(total(splitBasicLands({ ...NO_COLORS, U: 5, B: 5 }, 16))).toBe(16);
  });

  it('ne donne rien sans symbole de couleur ni terrain', () => {
    expect(splitBasicLands(NO_COLORS)).toEqual(NO_COLORS);
    expect(splitBasicLands({ ...NO_COLORS, R: 3 }, 0)).toEqual(NO_COLORS);
  });

  it('limite à un terrain par couleur quand il y a plus de couleurs que de terrains', () => {
    expect(splitBasicLands({ W: 1, U: 5, B: 3, R: 1, G: 1 }, 2)).toEqual({
      ...NO_COLORS,
      U: 1,
      B: 1,
    });
  });
});
