import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  applyAppearance,
  motionAllowed,
  parseAppearance,
  setAppearance,
  setForcedMode,
} from './appearance';

afterEach(() => {
  setForcedMode(undefined);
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

  it('lit une apparence enregistrée, le style d’une extension compris', () => {
    expect(
      parseAppearance(
        '{"mode":"clair","ambiance":"fiche","fiche":"fin/clair","motion":"reduites"}',
      ),
    ).toEqual({
      mode: 'clair',
      ambiance: 'fiche',
      fiche: 'fin/clair',
      motion: 'reduites',
      setsDisplay: 'tuiles',
    });
    expect(parseAppearance('{"mode":"sombre","ambiance":"classique"}').ambiance).toBe('classique');
    // Un style mal nommé : retour à l'ambiance de l'extension ouverte.
    expect(parseAppearance('{"ambiance":"fiche","fiche":"../x"}')).toMatchObject({
      ambiance: 'extension',
      fiche: null,
    });
  });

  it('remplace les anciennes ambiances dessinées par le style de leur extension', () => {
    expect(parseAppearance('{"ambiance":"toile"}')).toMatchObject({
      ambiance: 'fiche',
      fiche: 'spm/comics',
    });
    expect(parseAppearance('{"ambiance":"cosmos"}')).toMatchObject({
      ambiance: 'fiche',
      fiche: 'trk/espace',
    });
  });

  it('reprend une apparence d’avant « Afficher les extensions » : des tuiles, le reste intact', () => {
    const avant = '{"mode":"clair","ambiance":"classique","fiche":null,"motion":"reduites"}';
    expect(parseAppearance(avant)).toEqual({
      mode: 'clair',
      ambiance: 'classique',
      fiche: null,
      motion: 'reduites',
      setsDisplay: 'tuiles',
    });
    expect(parseAppearance('{"setsDisplay":"bandeaux"}').setsDisplay).toBe('bandeaux');
    expect(parseAppearance('{"setsDisplay":"mosaïque"}').setsDisplay).toBe('tuiles');
  });

  it('reprend l’ancien réglage « theme » comme mode', () => {
    expect(parseAppearance('{"theme":"parchemin","motion":"completes"}')).toEqual({
      mode: 'clair',
      ambiance: 'extension',
      fiche: null,
      motion: 'completes',
      setsDisplay: 'tuiles',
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
      fiche: null,
      motion: 'completes',
      setsDisplay: 'tuiles',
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

describe('deux onglets du navigateur', () => {
  const CLE = 'compagnon-cards.apparence';
  /** Ce que l'autre onglet vient d'écrire. */
  const ecrire = (reglage: object) => {
    localStorage.setItem(CLE, JSON.stringify({ ...DEFAULT_APPEARANCE, ...reglage }));
  };

  it('ne perd pas un réglage changé dans l’autre', () => {
    setAppearance({ motion: 'reduites' });
    ecrire({ motion: 'reduites', setsDisplay: 'bandeaux' });
    setAppearance({ mode: 'clair' });
    expect(parseAppearance(localStorage.getItem(CLE))).toMatchObject({
      mode: 'clair',
      motion: 'reduites',
      setsDisplay: 'bandeaux',
    });
  });

  it('suit aussitôt un réglage changé dans l’autre', () => {
    setAppearance({ mode: 'sombre' });
    ecrire({ mode: 'clair' });
    window.dispatchEvent(
      new StorageEvent('storage', { key: CLE, newValue: localStorage.getItem(CLE) }),
    );
    expect(document.documentElement.dataset.mode).toBe('clair');
  });

  it('garde les choix de la visite quand l’appareil refuse de les écrire', () => {
    setAppearance({ setsDisplay: 'tuiles' });
    const refus = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota plein');
    });
    setAppearance({ motion: 'reduites' });
    setAppearance({ mode: 'clair' });
    expect(document.documentElement.dataset.mode).toBe('clair');
    expect(document.documentElement.dataset.motion).toBe('reduites');
    refus.mockRestore();
  });
});

describe('mode imposé par un style', () => {
  it('passe avant le réglage, puis le rend', () => {
    setAppearance({ mode: 'sombre' });
    setForcedMode('clair');
    expect(document.documentElement.dataset.mode).toBe('clair');
    setAppearance({ motion: 'reduites' });
    expect(document.documentElement.dataset.mode).toBe('clair');
    setForcedMode(undefined);
    expect(document.documentElement.dataset.mode).toBe('sombre');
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
