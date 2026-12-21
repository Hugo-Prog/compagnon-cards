import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GESTURE_EFFECTS } from '../../../domain/boosters/opening-effects';
import { SIGNATURE_OPENINGS } from '../../../domain/sets/set-style';
import {
  ALL_OPENING_EFFECTS,
  CHARGED_EFFECT_MS,
  effectDuration,
  FADE_EFFECT_MS,
  MAX_EFFECT_MS,
  MIN_EFFECT_MS,
  OPENING_EFFECTS,
} from './effects';

describe('registre des effets d’ouverture', () => {
  it('a un effet pour chaque geste et chaque ouverture signature', () => {
    for (const name of [...GESTURE_EFFECTS, ...SIGNATURE_OPENINGS]) {
      expect(OPENING_EFFECTS[name].name).toBe(name);
    }
    expect([...ALL_OPENING_EFFECTS].sort()).toEqual(Object.keys(OPENING_EFFECTS).sort());
    expect(ALL_OPENING_EFFECTS).toHaveLength(12);
  });

  it('fait durer chaque effet de 1,5 à 3 secondes, avec un libellé pour l’annonce', () => {
    for (const effect of Object.values(OPENING_EFFECTS)) {
      expect(effect.duration).toBeGreaterThanOrEqual(MIN_EFFECT_MS);
      expect(effect.duration).toBeLessThanOrEqual(MAX_EFFECT_MS);
      expect(effect.label.length).toBeGreaterThan(10);
    }
    expect(CHARGED_EFFECT_MS).toBeGreaterThanOrEqual(MIN_EFFECT_MS);
  });

  it('dessine les décors de chaque effet', () => {
    for (const effect of Object.values(OPENING_EFFECTS)) {
      const { container, unmount } = render(<effect.Layers charged={false} />);
      expect(container.childElementCount).toBeGreaterThan(0);
      unmount();
    }
  });

  it('remplace chaque effet par un fondu court quand on réduit les animations', () => {
    for (const name of ALL_OPENING_EFFECTS) {
      expect(effectDuration(name, { motion: false })).toBe(FADE_EFFECT_MS);
    }
    expect(effectDuration('charge', { motion: true, charged: true })).toBe(CHARGED_EFFECT_MS);
    expect(effectDuration('charge', { motion: true })).toBe(OPENING_EFFECTS.charge.duration);
    expect(effectDuration('tirer', { motion: true, charged: true })).toBe(
      OPENING_EFFECTS.tirer.duration,
    );
  });
});
