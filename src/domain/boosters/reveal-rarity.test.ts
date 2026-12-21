import { describe, expect, it } from 'vitest';
import { legendGroup, rarityLegend, revealRarity } from './reveal-rarity';

describe('revealRarity', () => {
  it('donne le palier d’effet de chaque rareté', () => {
    expect(revealRarity('common', false)).toEqual({ tier: 'commune', foil: false });
    expect(revealRarity('uncommon', false).tier).toBe('peu-commune');
    expect(revealRarity('rare', false).tier).toBe('rare');
    expect(revealRarity('mythic', true)).toEqual({ tier: 'mythique', foil: true });
  });

  it('met en scène une carte spéciale ou bonus comme une rare, une inconnue comme une commune', () => {
    expect(revealRarity('special', false).tier).toBe('rare');
    expect(revealRarity('bonus', false).tier).toBe('rare');
    expect(revealRarity(undefined, false).tier).toBe('commune');
  });
});

describe('légende des raretés', () => {
  it('range toute carte brillante avec les brillantes', () => {
    expect(legendGroup(revealRarity('common', true))).toBe('brillante');
    expect(legendGroup(revealRarity('mythic', true))).toBe('brillante');
    expect(legendGroup(revealRarity('uncommon', false))).toBe('peu-commune');
  });

  it('compte chaque groupe, du plus rare au plus courant, sans les groupes vides', () => {
    const booster = [
      ...Array.from({ length: 9 }, () => revealRarity('common', false)),
      ...Array.from({ length: 3 }, () => revealRarity('uncommon', false)),
      revealRarity('common', true),
      revealRarity('mythic', false),
    ];
    expect(rarityLegend(booster)).toEqual([
      { group: 'mythique', count: 1 },
      { group: 'brillante', count: 1 },
      { group: 'peu-commune', count: 3 },
      { group: 'commune', count: 9 },
    ]);
    expect(rarityLegend([])).toEqual([]);
  });
});
