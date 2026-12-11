import { describe, expect, it } from 'vitest';
import type { Color } from '../cards/card';
import { fakeCard } from '../../test/fictional-pool';
import { toEntries } from './deck-proposals';
import {
  averageCmc,
  cardValue,
  createDeckScorer,
  curveOf,
  planMana,
  totalPips,
  type Entry,
} from './deck-score';
import { buildSynergyIndex } from './synergy';

const creatures = (n: number, cmc: number, color: Color = 'R') =>
  Array.from({ length: n }, (_, i) => ({
    card: fakeCard({ name: `Bête ${cmc}-${i}`, cmc, stats: [cmc + 1, cmc] }, color),
    qty: 1,
  }));
const sorceries = (n: number, cmc: number, color: Color = 'R') =>
  Array.from({ length: n }, (_, i) => ({
    card: fakeCard({ name: `Sort ${i}`, cmc, type: 'Sorcery', text: 'Draw two cards.' }, color),
    qty: 1,
  }));
const scorerFor = (entries: Entry[]) =>
  createDeckScorer(buildSynergyIndex(entries.map((e) => e.card)));

describe('outils du score', () => {
  it('compte la courbe, la moyenne et les symboles', () => {
    const entries = toEntries([...creatures(2, 1), ...creatures(3, 2, 'G'), ...creatures(1, 8)]);
    expect(curveOf(entries)).toEqual([0, 2, 3, 0, 0, 0, 1]);
    expect(averageCmc(entries)).toBeCloseTo(16 / 6, 10);
    expect(averageCmc([])).toBe(0);
    expect(totalPips(entries)).toMatchObject({ R: 3, G: 3 });
  });

  it('valorise davantage les cartes au-dessus de 3', () => {
    expect(cardValue(2.5)).toBe(2.5);
    expect(cardValue(4)).toBe(5);
  });
});

describe('planMana', () => {
  const spells = toEntries([...creatures(12, 2, 'R'), ...creatures(11, 3, 'G')]);

  it('répartit 17 terrains de base selon les symboles', () => {
    const mana = planMana(spells, []);
    expect(mana.basics).toMatchObject({ R: 9, G: 8 });
    expect(mana.sources).toEqual(mana.basics);
    expect(mana.lands).toBe(17);
  });

  it('prend les terrains spéciaux utiles, et ignore les autres', () => {
    const lands = toEntries([
      {
        card: fakeCard({ name: 'Bicolore', cmc: 0, type: 'Land', text: '{T}: Add {R} or {G}.' }),
        qty: 1,
      },
      {
        card: fakeCard({ name: 'Inutile', cmc: 0, type: 'Land', text: '{T}: Add {W} or {U}.' }),
        qty: 1,
      },
    ]);
    const mana = planMana(spells, lands);
    expect(mana.nonbasics.map((l) => l.card.name)).toEqual(['Bicolore']);
    expect(mana.basics.R + mana.basics.G).toBe(16);
    expect(mana.sources.R + mana.sources.G).toBe(18);
  });

  it('donne au moins 3 sources à une couleur légère', () => {
    const splash = toEntries([
      ...creatures(12, 2, 'R'),
      ...creatures(10, 3, 'G'),
      ...creatures(1, 5, 'B'),
    ]);
    expect(planMana(splash, [], 'B').sources.B).toBe(3);
    // Un sort qui fixe le mana compte comme une source.
    expect(planMana(splash, [], 'B', { B: 1 }).sources.B).toBe(2);
  });
});

describe('createDeckScorer', () => {
  it('pénalise un deck avec trop peu de créatures', () => {
    const fewCreatures = toEntries([...creatures(8, 3), ...sorceries(15, 3)]);
    const good = toEntries([...creatures(16, 3), ...sorceries(7, 3)]);
    const score = scorerFor([...fewCreatures, ...good]);
    expect(score(fewCreatures, planMana(fewCreatures, [])).creatures).toBeCloseTo(6 * 0.8, 10);
    expect(score(good, planMana(good, [])).creatures).toBe(0);
  });

  it('pénalise une courbe trop haute et le manque de cartes à 2', () => {
    const high = toEntries([...creatures(15, 6), ...creatures(8, 4)]);
    const score = scorerFor(high);
    const s = score(high, planMana(high, []));
    expect(s.curve).toBeGreaterThan(10);
  });

  it('pénalise les cartes manquantes et la couleur légère', () => {
    const short = toEntries(creatures(20, 3));
    const score = scorerFor(short);
    expect(score(short, planMana(short, [])).missing).toBe(9);
    const withSplash = toEntries([...creatures(20, 3), ...creatures(2, 4, 'B')]);
    expect(score(withSplash, planMana(withSplash, [], 'B'), 'B').splash).toBeCloseTo(0.6, 10);
  });

  it('trouve le mana plus fiable avec deux couleurs équilibrées qu’avec une couleur sous-représentée', () => {
    const deck = toEntries([...creatures(12, 2, 'R'), ...creatures(11, 2, 'G')]);
    const score = scorerFor(deck);
    const balanced = score(deck, planMana(deck, []));
    const skewed = planMana(deck, []);
    skewed.sources = { ...skewed.sources, R: 14, G: 3 };
    expect(score(deck, skewed).mana).toBeGreaterThan(balanced.mana);
    expect(score(deck, planMana(deck, [])).total).toBeCloseTo(balanced.total, 10);
  });
});
