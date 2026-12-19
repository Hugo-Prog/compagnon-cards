import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  applyAppearance,
  motionAllowed,
  parseAppearance,
  setAppearance,
} from './appearance';

afterEach(() => {
  setAppearance(DEFAULT_APPEARANCE);
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('parseAppearance', () => {
  it("donne l'apparence par défaut sans valeur ou avec une valeur abîmée", () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{pas du json')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"theme":"néon","motion":42}')).toEqual(DEFAULT_APPEARANCE);
  });

  it('lit une apparence enregistrée', () => {
    expect(parseAppearance('{"theme":"parchemin","motion":"reduites"}')).toEqual({
      theme: 'parchemin',
      motion: 'reduites',
    });
  });
});

describe('setAppearance', () => {
  it('enregistre le choix et le pose sur la page, couleur de barre comprise', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);

    setAppearance({ theme: 'parchemin' });

    expect(document.documentElement.dataset.theme).toBe('parchemin');
    expect(document.documentElement.dataset.motion).toBe('completes');
    expect(meta.getAttribute('content')).toBe('#1f2a44');
    expect(parseAppearance(localStorage.getItem('compagnon-cards.apparence'))).toEqual({
      theme: 'parchemin',
      motion: 'completes',
    });
    meta.remove();
  });

  it('applyAppearance reprend le choix en cours', () => {
    setAppearance({ motion: 'reduites' });
    document.documentElement.dataset.motion = '';
    applyAppearance();
    expect(document.documentElement.dataset.motion).toBe('reduites');
  });
});

describe('motionAllowed', () => {
  const systeme = (reduce: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('reduce'),
    }));

  it('suit le réglage de l’appli', () => {
    systeme(false);
    expect(motionAllowed()).toBe(true);
    setAppearance({ motion: 'reduites' });
    expect(motionAllowed()).toBe(false);
  });

  it('respecte la préférence du système', () => {
    systeme(true);
    expect(motionAllowed()).toBe(false);
  });
});
