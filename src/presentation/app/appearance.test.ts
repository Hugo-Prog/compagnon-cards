import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  applyAppearance,
  effectiveAmbiance,
  motionAllowed,
  parseAppearance,
  setAppearance,
  setOpenExtensionAmbiance,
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
    expect(parseAppearance('{"mode":"néon","ambiance":"disco","motion":42}')).toEqual(
      DEFAULT_APPEARANCE,
    );
  });

  it('lit une apparence enregistrée', () => {
    expect(parseAppearance('{"mode":"clair","ambiance":"cosmos","motion":"reduites"}')).toEqual({
      mode: 'clair',
      ambiance: 'cosmos',
      motion: 'reduites',
    });
    expect(parseAppearance('{"mode":"sombre","ambiance":"classique"}').ambiance).toBe('classique');
  });

  it('reprend l’ancien réglage « theme » comme mode', () => {
    expect(parseAppearance('{"theme":"parchemin","motion":"completes"}')).toEqual({
      mode: 'clair',
      ambiance: 'extension',
      motion: 'completes',
    });
    expect(parseAppearance('{"theme":"nuit"}').mode).toBe('sombre');
  });
});

describe('setAppearance', () => {
  it('enregistre le choix et le pose sur la page, couleur de barre comprise', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);

    setAppearance({ mode: 'clair', ambiance: 'classique' });

    const root = document.documentElement;
    expect(root.dataset.mode).toBe('clair');
    expect(root.dataset.ambiance).toBe('classique');
    expect(root.dataset.motion).toBe('completes');
    expect(meta.getAttribute('content')).toBe('#1f2a44');
    expect(parseAppearance(localStorage.getItem('compagnon-cards.apparence'))).toEqual({
      mode: 'clair',
      ambiance: 'classique',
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

describe('ambiance', () => {
  it('prend celle de l’extension ouverte, selon le réglage', () => {
    setAppearance({ ambiance: 'extension' });
    expect(document.documentElement.dataset.ambiance).toBe('classique');
    setOpenExtensionAmbiance('toile');
    expect(document.documentElement.dataset.ambiance).toBe('toile');

    setAppearance({ ambiance: 'classique' });
    expect(document.documentElement.dataset.ambiance).toBe('classique');
    setAppearance({ ambiance: 'cosmos' });
    expect(document.documentElement.dataset.ambiance).toBe('cosmos');

    setOpenExtensionAmbiance(undefined);
    expect(effectiveAmbiance({ ...DEFAULT_APPEARANCE, ambiance: 'extension' })).toBe('classique');
    expect(effectiveAmbiance({ ...DEFAULT_APPEARANCE, ambiance: 'extension' }, 'cosmos')).toBe(
      'cosmos',
    );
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
