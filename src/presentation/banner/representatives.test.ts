import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_REPRESENTATIVES,
  parseRepresentatives,
  reloadRepresentatives,
  toggleRepresentative,
  useRepresentatives,
} from './representatives';

const KEY = 'compagnon-cards.representatives';

describe('cartes représentatives choisies', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadRepresentatives();
  });

  it('relit des choix valides et ignore les abîmés', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: {
        hob: ['hob/1', 'hob/1', 'pas une clé', 3, 'hob/2'],
        BAD: ['bad/1'],
        ltr: 'ltr/1',
        vide: [],
      },
    });
    expect(parseRepresentatives(raw)).toEqual({ hob: ['hob/1', 'hob/2'] });
    expect(parseRepresentatives(null)).toEqual({});
    expect(parseRepresentatives('{abîmé')).toEqual({});
    expect(parseRepresentatives(JSON.stringify({ schemaVersion: 2, sets: {} }))).toEqual({});
  });

  it('ajoute, retire et garde les choix sur l’appareil, et l’écran suit', () => {
    const { result } = renderHook(() => useRepresentatives('tst'));
    expect(result.current).toEqual([]);
    act(() => {
      toggleRepresentative('tst', 'tst/1');
      toggleRepresentative('tst', 'tst/2');
    });
    expect(result.current).toEqual(['tst/1', 'tst/2']);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      schemaVersion: 1,
      sets: { tst: ['tst/1', 'tst/2'] },
    });
    act(() => {
      toggleRepresentative('tst', 'tst/1');
      toggleRepresentative('tst', 'tst/2');
    });
    expect(result.current).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({ schemaVersion: 1, sets: {} });
  });

  it('s’arrête au nombre maximal de cartes', () => {
    for (let n = 1; n <= MAX_REPRESENTATIVES + 5; n++)
      toggleRepresentative('tst', `tst/${String(n)}`);
    const { result } = renderHook(() => useRepresentatives('tst'));
    expect(result.current).toHaveLength(MAX_REPRESENTATIVES);
  });
});
