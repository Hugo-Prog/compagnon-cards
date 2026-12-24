import { describe, expect, it } from 'vitest';
import { specialSetKind } from './special-set';

describe('specialSetKind', () => {
  it('nomme un produit spécial d’un mot', () => {
    expect(specialSetKind({ setType: 'token', digital: false })).toBe('jetons');
    expect(specialSetKind({ setType: 'promo', digital: true })).toBe('promos');
    expect(specialSetKind({ setType: 'commander', digital: false })).toBe('Commander');
  });

  it('dit « numérique » d’une extension sans cartes physiques, et rien d’un type inconnu', () => {
    expect(specialSetKind({ setType: 'expansion', digital: true })).toBe('numérique');
    expect(specialSetKind({ setType: 'vanguard', digital: false })).toBeUndefined();
  });
});
