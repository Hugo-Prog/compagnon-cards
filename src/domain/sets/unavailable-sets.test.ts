import { describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import {
  availableSets,
  isUnavailableSet,
  unavailableSet,
  UNAVAILABLE_SETS,
} from './unavailable-sets';

describe('extensions non proposées', () => {
  it('ne compte que « The List », trop grande pour être chargée', () => {
    expect(UNAVAILABLE_SETS).toEqual([{ code: 'plst', name: 'The List' }]);
  });

  it('reconnaît une extension non proposée à son code, quelle que soit la casse', () => {
    expect(isUnavailableSet('plst')).toBe(true);
    expect(isUnavailableSet('PLST')).toBe(true);
    expect(unavailableSet('Plst')?.name).toBe('The List');
  });

  it('laisse les autres extensions, même de code voisin', () => {
    for (const code of ['fdn', 'hob', 'ulst', 'pls', 'plist', '']) {
      expect(isUnavailableSet(code), code).toBe(false);
      expect(unavailableSet(code), code).toBeUndefined();
    }
  });

  it('retire les extensions non proposées d’une liste, sans la modifier ni la réordonner', () => {
    const sets = [makeSet({ code: 'aaa' }), makeSet({ code: 'plst' }), makeSet({ code: 'bbb' })];
    expect(availableSets(sets).map((set) => set.code)).toEqual(['aaa', 'bbb']);
    expect(sets).toHaveLength(3);
    expect(availableSets([])).toEqual([]);
  });
});
