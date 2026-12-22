import { describe, expect, it } from 'vitest';
import { isTooManyRequests } from './too-many-requests';

describe('isTooManyRequests', () => {
  it('reconnaît une erreur dont le statut est 429', () => {
    expect(isTooManyRequests(Object.assign(new Error('ralentir'), { status: 429 }))).toBe(true);
  });

  it('ne confond pas avec les autres erreurs', () => {
    expect(isTooManyRequests(Object.assign(new Error('introuvable'), { status: 404 }))).toBe(false);
    expect(isTooManyRequests(new Error('hors ligne'))).toBe(false);
    expect(isTooManyRequests({ status: 429 })).toBe(false);
    expect(isTooManyRequests(undefined)).toBe(false);
  });
});
