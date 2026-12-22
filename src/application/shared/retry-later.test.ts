import { describe, expect, it } from 'vitest';
import { mustRetryLater } from './retry-later';

describe('mustRetryLater', () => {
  it('reconnaît une erreur dont le statut est 429', () => {
    expect(mustRetryLater(Object.assign(new Error('ralentir'), { status: 429 }))).toBe(true);
  });

  it('reconnaît une erreur qui porte un délai à attendre', () => {
    expect(mustRetryLater(Object.assign(new Error('à l’arrêt'), { retryAfterMs: 60_000 }))).toBe(
      true,
    );
  });

  it('ne confond pas avec les autres erreurs', () => {
    expect(mustRetryLater(Object.assign(new Error('introuvable'), { status: 404 }))).toBe(false);
    expect(mustRetryLater(Object.assign(new Error('réseau'), { retryAfterMs: undefined }))).toBe(
      false,
    );
    expect(mustRetryLater(new Error('hors ligne'))).toBe(false);
    expect(mustRetryLater({ status: 429 })).toBe(false);
    expect(mustRetryLater(undefined)).toBe(false);
  });
});
