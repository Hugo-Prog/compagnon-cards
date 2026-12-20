import { describe, expect, it } from 'vitest';
import { ofName, ofPlayer } from './labels';

describe('libellés', () => {
  it('élide « de » devant un nom de joueur qui commence par une voyelle', () => {
    expect(ofPlayer('Moi')).toBe('de Moi');
    expect(ofPlayer('Adversaire')).toBe('d’Adversaire');
    expect(ofPlayer('Émile')).toBe('d’Émile');
    expect(ofPlayer('  Inès ')).toBe('d’Inès');
    expect(ofPlayer('Hugo')).toBe('de Hugo');
    expect(ofPlayer('')).toBe('de ce joueur');
  });

  it('élide aussi devant un nom d’extension ou d’artiste', () => {
    expect(ofName('Aetherdrift', 'l’extension')).toBe('d’Aetherdrift');
    expect(ofName('Brumes de Test', 'l’extension')).toBe('de Brumes de Test');
    expect(ofName('Anna Steinbauer', 'artiste inconnu')).toBe('d’Anna Steinbauer');
    expect(ofName(' ', 'l’extension')).toBe('de l’extension');
  });
});
