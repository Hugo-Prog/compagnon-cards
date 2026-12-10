import { describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import {
  compareByReleaseDesc,
  isLimitedSet,
  matchesQuery,
  normalizeText,
  selectSets,
} from './select-sets';

describe('normalizeText', () => {
  it('retire les accents et met en minuscules', () => {
    expect(normalizeText('  Éclat Forgé ')).toBe('eclat forge');
  });
});

describe('isLimitedSet', () => {
  it('accepte une extension classique', () => {
    expect(isLimitedSet(makeSet({ setType: 'core' }))).toBe(true);
  });

  it('refuse une extension numérique ou hors limité', () => {
    expect(isLimitedSet(makeSet({ digital: true }))).toBe(false);
    expect(isLimitedSet(makeSet({ setType: 'token' }))).toBe(false);
  });
});

describe('matchesQuery', () => {
  const set = makeSet({ code: 'abc', name: 'Château des Épreuves' });

  it('trouve par nom, sans tenir compte des accents ni des majuscules', () => {
    expect(matchesQuery(set, 'chateau')).toBe(true);
    expect(matchesQuery(set, 'EPREUVES')).toBe(true);
  });

  it('trouve par code exact', () => {
    expect(matchesQuery(set, 'ABC')).toBe(true);
    expect(matchesQuery(set, 'ab')).toBe(false);
  });

  it('accepte tout quand la recherche est vide', () => {
    expect(matchesQuery(set, '   ')).toBe(true);
  });

  it('refuse ce qui ne correspond pas', () => {
    expect(matchesQuery(set, 'dragon')).toBe(false);
  });
});

describe('compareByReleaseDesc', () => {
  it('range la plus récente en premier et les dates inconnues à la fin', () => {
    const recente = makeSet({ name: 'B', releasedAt: '2026-01-01' });
    const ancienne = makeSet({ name: 'A', releasedAt: '2020-01-01' });
    const sansDate = makeSet({ name: 'C', releasedAt: null });
    expect([sansDate, ancienne, recente].sort(compareByReleaseDesc)).toEqual([
      recente,
      ancienne,
      sansDate,
    ]);
    expect([recente, sansDate].sort(compareByReleaseDesc)).toEqual([recente, sansDate]);
  });

  it('départage par nom à date égale', () => {
    const a = makeSet({ name: 'Alpha' });
    const b = makeSet({ name: 'Bêta' });
    expect([b, a].sort(compareByReleaseDesc)).toEqual([a, b]);
  });
});

describe('selectSets', () => {
  const sets = [
    makeSet({ code: 'old', name: 'Ancienne', releasedAt: '2019-05-01' }),
    makeSet({ code: 'new', name: 'Nouvelle', releasedAt: '2026-11-14' }),
    makeSet({ code: 'dig', name: 'Numérique', digital: true, setType: 'alchemy' }),
  ];

  it('garde par défaut les extensions de limité, triées par date', () => {
    const codes = selectSets(sets, { query: '', showAll: false }).map((s) => s.code);
    expect(codes).toEqual(['new', 'old']);
  });

  it('affiche tout sur demande', () => {
    expect(selectSets(sets, { query: '', showAll: true })).toHaveLength(3);
  });

  it('combine filtre et recherche sans modifier la liste reçue', () => {
    const copie = [...sets];
    const codes = selectSets(sets, { query: 'nouv', showAll: false }).map((s) => s.code);
    expect(codes).toEqual(['new']);
    expect(sets).toEqual(copie);
  });
});
