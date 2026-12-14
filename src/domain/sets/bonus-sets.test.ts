import { describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { bonusSetCodes } from './bonus-sets';

describe('bonusSetCodes', () => {
  it('garde les extensions rattachées qui sortent des boosters', () => {
    const sets = [
      makeSet({ code: 'abc' }),
      makeSet({ code: 'zbo', parentSetCode: 'abc', setType: 'masterpiece' }),
      makeSet({ code: 'xbo', parentSetCode: 'abc', setType: 'expansion' }),
      makeSet({ code: 'pabc', parentSetCode: 'abc', setType: 'promo' }),
      makeSet({ code: 'tabc', parentSetCode: 'abc', setType: 'token' }),
      makeSet({ code: 'abcc', parentSetCode: 'abc', setType: 'commander' }),
      makeSet({ code: 'yabc', parentSetCode: 'abc', setType: 'expansion', digital: true }),
      makeSet({ code: 'aut', parentSetCode: 'def', setType: 'masterpiece' }),
    ];

    expect(bonusSetCodes('ABC', sets)).toEqual(['xbo', 'zbo']);
  });

  it('ne renvoie rien sans extension rattachée', () => {
    expect(bonusSetCodes('abc', [makeSet({ code: 'abc' })])).toEqual([]);
  });
});
