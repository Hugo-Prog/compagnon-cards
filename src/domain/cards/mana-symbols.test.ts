import { describe, expect, it } from 'vitest';
import { describeSymbol, parseManaCost, splitSymbols } from './mana-symbols';

describe('parseManaCost', () => {
  it('lit les symboles entre accolades', () => {
    expect(parseManaCost('{2}{R}{W/U}')).toEqual(['2', 'R', 'W/U']);
    expect(parseManaCost('')).toEqual([]);
  });
});

describe('splitSymbols', () => {
  it('sépare le texte et les symboles, dans l’ordre', () => {
    expect(splitSymbols('{T}: Add {G}.')).toEqual([
      { kind: 'symbol', code: 'T' },
      { kind: 'text', text: ': Add ' },
      { kind: 'symbol', code: 'G' },
      { kind: 'text', text: '.' },
    ]);
    expect(splitSymbols('Vol')).toEqual([{ kind: 'text', text: 'Vol' }]);
  });
});

describe('describeSymbol', () => {
  it.each([
    ['1', '1 mana générique'],
    ['3', '3 manas génériques'],
    ['X', 'X manas génériques'],
    ['R', 'un mana rouge'],
    ['C', 'un mana incolore'],
    ['T', 'engager'],
    ['Q', 'dégager'],
    ['G/P', 'un mana vert phyrexian'],
    ['W/U', 'un mana hybride blanc ou bleu'],
    ['2/B', 'un mana hybride 2 générique ou noir'],
    ['???', '???'],
  ])('« %s » se lit « %s »', (code, texte) => {
    expect(describeSymbol(code)).toBe(texte);
  });
});
