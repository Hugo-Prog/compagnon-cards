import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  loadFavorites,
  MAX_FAVORITES,
  parseFavorites,
  reloadFavorites,
  storeFavorites,
  toggleFavorite,
  toggleFavoriteCard,
  useFavorites,
  useSetFavorites,
} from './backdrop-favorites';

afterEach(() => {
  localStorage.clear();
});

const enveloppe = (parExtension: unknown, schemaVersion: unknown = 1) =>
  JSON.stringify({ schemaVersion, parExtension });

describe('cartes favorites pour le fond de partie', () => {
  it('relit les favoris, en écartant ce qui est abîmé ou d’un autre format', () => {
    expect(parseFavorites(null)).toEqual({});
    expect(parseFavorites('{pas du json')).toEqual({});
    expect(parseFavorites(enveloppe({ spm: ['spm/1'] }, 2))).toEqual({});
    expect(parseFavorites(enveloppe(null))).toEqual({});
    expect(
      parseFavorites(
        enveloppe({
          spm: ['spm/1', 'spm/1', 'mar/12', 3, 'id-scryfall-0000-0000-0000-000000000000', '<b>'],
          '../x': ['spm/2'],
          blb: [],
          stk: 'stk/4',
        }),
      ),
    ).toEqual({ spm: ['spm/1', 'mar/12'] });
  });

  it('garde au plus MAX_FAVORITES favorites par extension', () => {
    const beaucoup = Array.from({ length: MAX_FAVORITES + 5 }, (_, i) => `spm/${String(i)}`);
    expect(parseFavorites(enveloppe({ spm: beaucoup })).spm).toHaveLength(MAX_FAVORITES);
    let favoris = { spm: beaucoup.slice(0, MAX_FAVORITES) };
    favoris = { ...toggleFavorite(favoris, 'spm', 'spm/999') } as { spm: string[] };
    expect(favoris.spm).toHaveLength(MAX_FAVORITES);
    expect(favoris.spm.at(-1)).toBe('spm/999');
  });

  it('ajoute puis retire une favorite, extension par extension', () => {
    let favoris = toggleFavorite({}, 'spm', 'spm/1');
    favoris = toggleFavorite(favoris, 'spm', 'mar/12');
    favoris = toggleFavorite(favoris, 'stk', 'stk/4');
    expect(favoris).toEqual({ spm: ['spm/1', 'mar/12'], stk: ['stk/4'] });
    favoris = toggleFavorite(favoris, 'stk', 'stk/4');
    expect(favoris).toEqual({ spm: ['spm/1', 'mar/12'] });
  });

  it('enregistre puis recharge les favoris sur l’appareil, dans une enveloppe versionnée', () => {
    storeFavorites({ spm: ['spm/1'] });
    expect(JSON.parse(localStorage.getItem('compagnon-cards.partie.favorites') ?? '')).toEqual({
      schemaVersion: 1,
      parExtension: { spm: ['spm/1'] },
    });
    expect(loadFavorites()).toEqual({ spm: ['spm/1'] });
  });
});

describe('favorites partagées', () => {
  it('reprennent une fois les représentatives choisies avant, et suivent les étoiles', () => {
    localStorage.clear();
    localStorage.setItem(
      'compagnon-cards.partie.favorites',
      JSON.stringify({ schemaVersion: 1, parExtension: { spm: ['spm/1'] } }),
    );
    localStorage.setItem(
      'compagnon-cards.representatives',
      JSON.stringify({ schemaVersion: 1, sets: { spm: ['spm/2', 'spm/1'], hob: ['hob/3'] } }),
    );
    reloadFavorites();
    const { result } = renderHook(() => useFavorites());
    expect(result.current).toEqual({ spm: ['spm/1', 'spm/2'], hob: ['hob/3'] });
    // L'ancienne liste a été fondue : elle disparaît.
    expect(localStorage.getItem('compagnon-cards.representatives')).toBeNull();

    const { result: spm } = renderHook(() => useSetFavorites('spm'));
    act(() => {
      toggleFavoriteCard('spm', 'spm/1');
    });
    expect(spm.current).toEqual(['spm/2']);
    expect(parseFavorites(localStorage.getItem('compagnon-cards.partie.favorites'))).toEqual({
      spm: ['spm/2'],
      hob: ['hob/3'],
    });
    localStorage.clear();
    reloadFavorites();
  });
});
