import { describe, expect, it } from 'vitest';
import { swipeDirection } from './swipe';

describe('swipeDirection', () => {
  it('reconnaît un balayage horizontal franc', () => {
    expect(swipeDirection(-120, 10)).toBe('next');
    expect(swipeDirection(120, -10)).toBe('previous');
  });

  it('ignore un geste court ou surtout vertical', () => {
    expect(swipeDirection(-40, 0)).toBeNull();
    expect(swipeDirection(-100, 90)).toBeNull();
  });
});
