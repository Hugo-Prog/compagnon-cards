import { describe, expect, it } from 'vitest';
import { formatBytes, formatCardCount, formatReleaseDate } from './format';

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

  it('écrit les tailles en unités décimales', () => {
    expect(formatBytes(850)).toBe('850 o');
    expect(formatBytes(15_000)).toBe('15 Ko');
    expect(formatBytes(28_430_000)).toBe('28,4 Mo');
    expect(formatBytes(1_200_000_000)).toBe('1,2 Go');
  });
});
