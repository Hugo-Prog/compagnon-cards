import { describe, expect, it } from 'vitest';
import { fakeCard, fictionalPool } from '../../test/fictional-pool';
import { toEntries } from './deck-proposals';
import { createDeckScorer } from './deck-score';
import { fitsColors, fixesColor, searchDeck, trySplash } from './deck-search';
import { buildSynergyIndex } from './synergy';

const entries = toEntries(fictionalPool());
const scorer = createDeckScorer(buildSynergyIndex(entries.map((e) => e.card)));

describe('outils de recherche', () => {
  it('vérifie les couleurs d’une carte', () => {
    const [red] = toEntries([{ card: fakeCard({ name: 'R', cmc: 1 }, 'R'), qty: 1 }]);
    const [colorless] = toEntries([{ card: fakeCard({ name: 'C', cmc: 2 }), qty: 1 }]);
    if (red === undefined || colorless === undefined) throw new Error('cartes manquantes');
    expect(fitsColors(red, ['R', 'G'])).toBe(true);
    expect(fitsColors(red, ['W', 'G'])).toBe(false);
    expect(fitsColors(colorless, ['W'])).toBe(true);
  });

  it('reconnaît ce qui produit une couleur', () => {
    const fixers = toEntries([
      {
        card: fakeCard({ name: 'Terrain', cmc: 0, type: 'Land', text: '{T}: Add {B} or {G}.' }),
        qty: 1,
      },
      {
        card: fakeCard(
          {
            name: 'Rituel',
            cmc: 2,
            type: 'Sorcery',
            text: 'Search your library for a basic land card.',
          },
          'G',
        ),
        qty: 1,
      },
      { card: fakeCard({ name: 'Elfe', cmc: 1, text: '{T}: Add {B}.' }, 'G'), qty: 1 },
      { card: fakeCard({ name: 'Rien', cmc: 1, text: 'Draw a card.' }, 'G'), qty: 1 },
    ]);
    expect(fixers.map((f) => fixesColor(f, 'B'))).toEqual([true, true, true, false]);
  });
});

describe('searchDeck', () => {
  it('construit 23 sorts dans les couleurs demandées et explique ses échanges', () => {
    const result = searchDeck(entries, ['R', 'G'], scorer);
    expect(result.spells).toHaveLength(23);
    expect(result.spells.every((e) => fitsColors(e, ['R', 'G']))).toBe(true);
    for (const swap of result.swaps) {
      expect(swap.reason).toMatch(/ remplace .* : /);
      expect(result.spells).toContain(swap.added);
      expect(result.spells).not.toContain(swap.removed);
    }
  });

  it('ne fait pas moins bien que le deck de départ', () => {
    const result = searchDeck(entries, ['W', 'U'], scorer);
    const start = [...entries]
      .filter((e) => e.evaluation.kind !== 'land' && fitsColors(e, ['W', 'U']))
      .sort((a, b) => b.evaluation.score - a.evaluation.score)
      .slice(0, 23);
    expect(result.score.total).toBeGreaterThanOrEqual(scorer(start, result.mana).total - 1e-9);
  });

  it('n’ajoute pas de couleur légère à un deck incomplet', () => {
    const few = toEntries([
      ...fictionalPool()
        .filter((p) => p.card.colors[0] === 'R')
        .slice(0, 8),
      {
        card: fakeCard(
          {
            name: 'Fin',
            cmc: 3,
            type: 'Sorcery',
            text: 'Destroy target creature.',
            rarity: 'rare',
          },
          'B',
        ),
        qty: 1,
      },
      { card: fakeCard({ name: 'Terrain', cmc: 0, type: 'Land', text: '{T}: Add {B}.' }), qty: 1 },
    ]);
    const small = createDeckScorer(buildSynergyIndex(few.map((e) => e.card)));
    const base = searchDeck(few, ['R', 'G'], small);
    expect(base.spells.length).toBeLessThan(18);
    expect(trySplash(base, few, small)).toBe(base);
  });
});
