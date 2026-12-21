import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasSeenGestureGuide, markGestureGuideSeen } from './gesture-guide';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('guide des gestes', () => {
  it('ne sert qu’une fois sur l’appareil', () => {
    expect(hasSeenGestureGuide()).toBe(false);
    markGestureGuideSeen();
    expect(hasSeenGestureGuide()).toBe(true);
  });

  it('supporte un stockage refusé', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('plein');
    });
    expect(() => {
      markGestureGuideSeen();
    }).not.toThrow();
    expect(hasSeenGestureGuide()).toBe(false);
  });
});
