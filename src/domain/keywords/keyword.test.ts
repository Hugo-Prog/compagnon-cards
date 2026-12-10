import { describe, expect, it } from 'vitest';
import { findKeyword, type KeywordDefinition } from './keyword';

const vol: KeywordDefinition = { en: 'Flying', fr: 'Vol', definition: 'd', example: 'e' };

describe('findKeyword', () => {
  it('trouve un mot-clé par son nom anglais, sans tenir compte de la casse', () => {
    expect(findKeyword([vol], 'flying')).toBe(vol);
    expect(findKeyword([vol], 'Trample')).toBeUndefined();
  });
});
