import { describe, expect, it } from 'vitest';
import { deckAuraStyle } from './aura';

describe('deckAuraStyle', () => {
  it('reprend les deux couleurs du deck', () => {
    expect(deckAuraStyle(['U', 'R'])).toEqual({
      '--aura-1': 'var(--mana-U)',
      '--aura-2': 'var(--mana-R)',
    });
  });

  it('répète la couleur unique', () => {
    expect(deckAuraStyle(['G'])).toEqual({
      '--aura-1': 'var(--mana-G)',
      '--aura-2': 'var(--mana-G)',
    });
  });

  it('ne pose rien sans couleur', () => {
    expect(deckAuraStyle([])).toEqual({});
  });
});
