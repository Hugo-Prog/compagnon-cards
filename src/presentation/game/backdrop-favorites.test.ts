import { afterEach, describe, expect, it } from 'vitest';
import {
  loadFavorites,
  parseFavorites,
  storeFavorites,
  toggleFavorite,
} from './backdrop-favorites';

afterEach(() => {
  localStorage.clear();
});

describe('cartes favorites pour le fond de partie', () => {
  it('relit les favoris, en écartant ce qui est abîmé', () => {
    expect(parseFavorites(null)).toEqual({});
    expect(parseFavorites('{pas du json')).toEqual({});
    expect(parseFavorites('[1, 2]')).toEqual({});
    expect(
      parseFavorites(
        JSON.stringify({ spm: ['c1', 'c1', 'c2', 3, '<b>'], '../x': ['c3'], blb: [], stk: 'c4' }),
      ),
    ).toEqual({ spm: ['c1', 'c2'] });
  });

  it('ajoute puis retire une favorite, extension par extension', () => {
    let favoris = toggleFavorite({}, 'spm', 'c1');
    favoris = toggleFavorite(favoris, 'spm', 'c2');
    favoris = toggleFavorite(favoris, 'stk', 'k1');
    expect(favoris).toEqual({ spm: ['c1', 'c2'], stk: ['k1'] });
    favoris = toggleFavorite(favoris, 'stk', 'k1');
    expect(favoris).toEqual({ spm: ['c1', 'c2'] });
  });

  it('enregistre puis recharge les favoris sur l’appareil', () => {
    storeFavorites({ spm: ['c1'] });
    expect(loadFavorites()).toEqual({ spm: ['c1'] });
  });
});
