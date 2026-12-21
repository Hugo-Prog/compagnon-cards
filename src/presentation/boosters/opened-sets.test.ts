import { afterEach, describe, expect, it } from 'vitest';
import { hasOpenedBooster, markBoosterOpened, parseOpenedSets } from './opened-sets';

afterEach(() => {
  localStorage.clear();
});

describe('extensions dont un booster a déjà été ouvert', () => {
  it('retient le premier booster ouvert dans une extension, une seule fois', () => {
    expect(hasOpenedBooster('spm')).toBe(false);
    markBoosterOpened('SPM');
    markBoosterOpened('spm');
    markBoosterOpened('hob');
    expect(hasOpenedBooster('spm')).toBe(true);
    expect(hasOpenedBooster('trk')).toBe(false);
    expect(localStorage.getItem('compagnon-cards.boosters-ouverts')).toBe(
      JSON.stringify({ schemaVersion: 1, sets: ['hob', 'spm'] }),
    );
  });

  it('ignore une valeur abîmée ou d’un autre format', () => {
    expect(parseOpenedSets(null).size).toBe(0);
    expect(parseOpenedSets('pas du json').size).toBe(0);
    expect(parseOpenedSets(JSON.stringify({ schemaVersion: 2, sets: ['spm'] })).size).toBe(0);
    expect([
      ...parseOpenedSets(JSON.stringify({ schemaVersion: 1, sets: ['spm', 3, 'X!'] })),
    ]).toEqual(['spm']);
    markBoosterOpened('code trop long');
    expect(localStorage.getItem('compagnon-cards.boosters-ouverts')).toBeNull();
  });
});
