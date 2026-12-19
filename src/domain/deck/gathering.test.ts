import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { NO_COLORS } from './mana-base';
import { clampGathered, gatheringProgress, pileOf, pileRank, toggleCopy } from './gathering';

describe('piles de couleur', () => {
  it('range comme un lot trié à la main', () => {
    expect(pileOf(makeCard({ colors: ['W'] }))).toEqual({ key: 'W', label: 'Blanc' });
    expect(pileOf(makeCard({ colors: ['U', 'W'] }))).toEqual({ key: 'WU', label: 'Blanc-bleu' });
    expect(pileOf(makeCard({ colors: ['W', 'G'] }))).toEqual({ key: 'WG', label: 'Vert-blanc' });
    expect(pileOf(makeCard({ colors: ['W', 'U', 'B'] })).key).toBe('multi');
    expect(pileOf(makeCard({ colors: [] })).key).toBe('incolore');
    expect(pileOf(makeCard({ colors: ['G'], typeLine: 'Land — Forest' })).key).toBe('terrain');
  });

  it('suit l’ordre blanc, blanc-bleu, bleu, bleu-noir…, puis incolores et terrains', () => {
    const ordre = ['incolore', 'UB', 'W', 'terrain', 'WU', 'U', 'inconnue'].sort(
      (a, b) => pileRank(a) - pileRank(b),
    );
    expect(ordre).toEqual(['W', 'WU', 'U', 'UB', 'incolore', 'terrain', 'inconnue']);
  });
});

describe('cartes mises de côté', () => {
  it('coche et décoche les exemplaires comme des étoiles', () => {
    expect(toggleCopy([], 'ours', 1)).toEqual([{ cardId: 'ours', qty: 1 }]);
    expect(toggleCopy([{ cardId: 'ours', qty: 1 }], 'ours', 3)).toEqual([
      { cardId: 'ours', qty: 3 },
    ]);
    expect(toggleCopy([{ cardId: 'ours', qty: 3 }], 'ours', 2)).toEqual([
      { cardId: 'ours', qty: 1 },
    ]);
    expect(toggleCopy([{ cardId: 'ours', qty: 1 }], 'ours', 1)).toEqual([]);
  });

  it('ne garde que ce qui est encore dans le deck', () => {
    expect(
      clampGathered(
        [
          { cardId: 'ours', qty: 3 },
          { cardId: 'parti', qty: 1 },
        ],
        [{ cardId: 'ours', qty: 2 }],
      ),
    ).toEqual([{ cardId: 'ours', qty: 2 }]);
  });

  it('compte la progression, terrains de base compris', () => {
    expect(
      gatheringProgress({
        cards: [
          { cardId: 'ours', qty: 2 },
          { cardId: 'loup', qty: 1 },
        ],
        gathered: [{ cardId: 'ours', qty: 2 }],
        basics: { ...NO_COLORS, G: 9, R: 8 },
        gatheredBasics: ['G'],
      }),
    ).toEqual({ done: 11, total: 20 });
  });
});
