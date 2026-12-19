import { describe, expect, it } from 'vitest';
import { ambianceOfSet } from './ambiance';

describe('ambiances d’extension', () => {
  it('reconnaît les extensions à leur nom', () => {
    expect(ambianceOfSet('Marvel’s Spider-Man')).toBe('toile');
    expect(ambianceOfSet('Marvel Universe')).toBe('toile');
    expect(ambianceOfSet('Star Trek')).toBe('cosmos');
    expect(ambianceOfSet('Star Trek Commander')).toBe('cosmos');
    expect(ambianceOfSet('Brumes de Test')).toBeUndefined();
  });
});
