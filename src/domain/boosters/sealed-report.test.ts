import { describe, expect, it } from 'vitest';
import type { Rarity } from '../cards/card';
import type { OpenedCard } from './open-booster';
import { sealedReport } from './sealed-report';

const RARETES: Readonly<Record<string, Rarity>> = {
  c1: 'common',
  c2: 'common',
  u1: 'uncommon',
  r1: 'rare',
  r2: 'rare',
  m1: 'mythic',
};
const cardOf = (id: string) => {
  const rarity = RARETES[id];
  return rarity ? { rarity } : undefined;
};
const sortie = (cardId: string, foil = false): OpenedCard => ({ cardId, foil, slot: 'test' });

describe('sealedReport', () => {
  it('compte les cartes et les boosters', () => {
    const report = sealedReport(
      [
        [sortie('c1'), sortie('c2'), sortie('r1')],
        [sortie('c1'), sortie('u1')],
      ],
      cardOf,
    );
    expect(report.cards).toBe(5);
    expect(report.boosters).toBe(2);
  });

  it('montre les mythiques d’abord, puis les rares, dans l’ordre des boosters', () => {
    const report = sealedReport(
      [
        [sortie('c1'), sortie('r1')],
        [sortie('r2', true), sortie('m1')],
        [sortie('inconnue'), sortie('u1')],
      ],
      cardOf,
    );
    expect(report.highlights).toEqual([
      { key: '1-1', cardId: 'm1', foil: false },
      { key: '0-1', cardId: 'r1', foil: false },
      { key: '1-0', cardId: 'r2', foil: true },
    ]);
  });

  it('rend un bilan vide sans booster', () => {
    expect(sealedReport([], cardOf)).toEqual({ cards: 0, boosters: 0, highlights: [] });
  });
});
