import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FAVORITE_SETS_KEY,
  loadFavoriteSets,
  parseFavoriteSets,
  toggleFavoriteSet,
  useFavoriteSets,
} from './favorite-sets';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const enveloppe = (codes: unknown, schemaVersion: unknown = 1) =>
  JSON.stringify({ schemaVersion, codes });

describe('extensions favorites', () => {
  it('relit les codes gardés, sans ce qui est abîmé, en double ou d’un autre format', () => {
    expect(parseFavoriteSets(null)).toEqual([]);
    expect(parseFavoriteSets('{pas du json')).toEqual([]);
    expect(parseFavoriteSets('null')).toEqual([]);
    expect(parseFavoriteSets('["spm"]')).toEqual([]);
    expect(parseFavoriteSets(enveloppe('spm'))).toEqual([]);
    // Un format à venir, écrit par une version plus récente de l'appli : pas lu de travers.
    expect(parseFavoriteSets(enveloppe(['spm'], 2))).toEqual([]);
    expect(parseFavoriteSets(enveloppe(['spm', 'spm', 3, '../x', 'HOB', 'trk']))).toEqual([
      'spm',
      'trk',
    ]);
  });

  it('ajoute puis retire une extension, et garde le choix sur l’appareil', () => {
    toggleFavoriteSet('spm');
    toggleFavoriteSet('trk');
    expect(JSON.parse(localStorage.getItem(FAVORITE_SETS_KEY) ?? '')).toEqual({
      schemaVersion: 1,
      codes: ['spm', 'trk'],
    });
    toggleFavoriteSet('spm');
    expect(loadFavoriteSets()).toEqual(['trk']);
  });

  it('repart de ce qui est gardé : un autre onglet a pu en étoiler une entre-temps', () => {
    toggleFavoriteSet('spm');
    localStorage.setItem(FAVORITE_SETS_KEY, enveloppe(['spm', 'fin']));
    toggleFavoriteSet('trk');
    expect(loadFavoriteSets()).toEqual(['spm', 'fin', 'trk']);
  });

  it('fait suivre l’écran, y compris un changement venu d’un autre onglet', () => {
    const { result, unmount } = renderHook(() => useFavoriteSets());
    act(() => {
      toggleFavoriteSet('spm');
    });
    expect(result.current).toEqual(['spm']);
    act(() => {
      localStorage.setItem(FAVORITE_SETS_KEY, enveloppe(['hob']));
      window.dispatchEvent(new StorageEvent('storage', { key: FAVORITE_SETS_KEY }));
    });
    expect(result.current).toEqual(['hob']);
    unmount();
  });

  it('garde le choix le temps de la visite si le stockage refuse d’écrire', () => {
    const ecriture = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('stockage plein');
    });
    toggleFavoriteSet('spm');
    expect(loadFavoriteSets()).toEqual(['spm']);
    ecriture.mockRestore();
    toggleFavoriteSet('trk');
    expect(parseFavoriteSets(localStorage.getItem(FAVORITE_SETS_KEY))).toEqual(['spm', 'trk']);
  });
});
