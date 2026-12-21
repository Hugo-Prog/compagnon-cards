import { describe, expect, it } from 'vitest';
import { bundledSetStyleSheets, parseSetStyleSheet } from './set-style-sheets';

const FICHE = {
  set: 'tst',
  version: 1,
  styles: [
    {
      id: 'nuit',
      label: 'Nuit',
      tone: 'sombre',
      gradient: [10, 20, 30],
      background: '#101010',
      title: 'var(--texte)',
      accent: '#ff0000',
      font: 'cinzel',
      shape: 'menu',
    },
  ],
  representatives: ['tst/12', 'bon/3a'],
};

describe('fiches de style des extensions', () => {
  it('lit une fiche valide', () => {
    expect(parseSetStyleSheet(FICHE).styles[0]?.font).toBe('cinzel');
  });

  it('refuse une fiche mal saisie', () => {
    const style = FICHE.styles[0];
    const fautes = [
      { ...FICHE, set: 'TST' },
      { ...FICHE, version: 2 },
      { ...FICHE, styles: [] },
      { ...FICHE, styles: [{ ...style, gradient: [10, 20, 300] }] },
      { ...FICHE, styles: [{ ...style, font: 'comic-sans' }] },
      { ...FICHE, styles: [{ ...style, shape: 'etoile' }] },
      { ...FICHE, styles: [{ ...style, accent: 'rouge' }] },
      { ...FICHE, styles: [{ ...style, image: 'https://exemple.test/x.png' }] },
      { ...FICHE, representatives: ['12'] },
      { ...FICHE, ouverture: 'confettis' },
      { ...FICHE, motsCles: 'Spider-Man' },
      { ...FICHE, motsCles: ['x'] },
      { ...FICHE, motsCles: ['—'] },
    ];
    for (const faute of fautes) expect(() => parseSetStyleSheet(faute)).toThrow();
  });

  it('lit l’ouverture signature et les mots-clés, facultatifs', () => {
    const fiche = parseSetStyleSheet({
      ...FICHE,
      ouverture: 'parchemin',
      motsCles: [' Bilbo ', 'Smaug'],
    });
    expect(fiche.ouverture).toBe('parchemin');
    expect(fiche.motsCles).toEqual(['Bilbo', 'Smaug']);
    expect(parseSetStyleSheet(FICHE).ouverture).toBeUndefined();
  });

  it('exige que le fichier porte le nom de son extension', () => {
    expect(bundledSetStyleSheets({ '/ambiances/tst.json': FICHE }).tst?.set).toBe('tst');
    expect(() => bundledSetStyleSheets({ '/ambiances/autre.json': FICHE })).toThrow(/tst\.json/);
  });

  it('lit toutes les fiches livrées avec l’appli', () => {
    const fiches = bundledSetStyleSheets();
    expect(Object.keys(fiches)).toEqual(expect.arrayContaining(['fin', 'hob', 'trk']));
    expect(fiches.fin?.styles.map((s) => s.id)).toEqual(['clair', 'menu']);
    // Ouvertures signatures et mots-clés décidés avec Hugo (21 décembre 2026).
    expect(fiches.spm).toMatchObject({ ouverture: 'bd' });
    expect(fiches.spm?.motsCles).toContain('Miles Morales');
    expect(fiches.trk).toMatchObject({ ouverture: 'dematerialisation' });
    expect(fiches.hob).toMatchObject({ ouverture: 'parchemin' });
    expect(fiches.ltr).toMatchObject({ ouverture: 'parchemin' });
    expect(fiches.fin).toMatchObject({ ouverture: 'cristal' });
    expect(fiches.msh).toMatchObject({ ouverture: 'bd' });
    expect(fiches.tla?.ouverture).toBeUndefined();
    expect(fiches.tla?.motsCles).toEqual(['Aang', 'Katara', 'Sokka', 'Zuko', 'Toph', 'Appa']);
  });
});
