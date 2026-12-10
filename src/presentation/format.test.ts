import { describe, expect, it } from 'vitest';
import { formatCardCount, formatReleaseDate } from './format';

describe('formats', () => {
  it('écrit les dates de sortie en toutes lettres', () => {
    expect(formatReleaseDate('2025-01-10')).toBe('10 janvier 2025');
    expect(formatReleaseDate(null)).toBe('date inconnue');
  });

  it('accorde « carte » au pluriel', () => {
    expect(formatCardCount(1)).toBe('1 carte');
    expect(formatCardCount(0)).toBe('0 carte');
    expect(formatCardCount(250)).toBe('250 cartes');
  });
});
