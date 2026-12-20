import { describe, expect, it } from 'vitest';
import { ofPlayer } from './labels';

describe('libellés', () => {
  it('élide « de » devant un nom de joueur qui commence par une voyelle', () => {
    expect(ofPlayer('Moi')).toBe('de Moi');
    expect(ofPlayer('Adversaire')).toBe('d’Adversaire');
    expect(ofPlayer('Émile')).toBe('d’Émile');
    expect(ofPlayer('  Inès ')).toBe('d’Inès');
    expect(ofPlayer('Hugo')).toBe('de Hugo');
    expect(ofPlayer('')).toBe('de ce joueur');
  });
});
