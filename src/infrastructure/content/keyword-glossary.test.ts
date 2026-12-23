import { describe, expect, it } from 'vitest';
import { loadKeywordGlossary } from './keyword-glossary';

describe('loadKeywordGlossary', () => {
  const glossary = loadKeywordGlossary();

  it('valide le fichier des mots-clés', () => {
    expect(glossary.length).toBeGreaterThanOrEqual(35);
  });

  it('n’a pas de doublon', () => {
    const noms = glossary.map((k) => k.en.toLowerCase());
    expect(new Set(noms).size).toBe(noms.length);
  });

  it('contient les mots-clés permanents', () => {
    const noms = glossary.map((k) => k.en);
    for (const nom of [
      'Flying',
      'Trample',
      'Deathtouch',
      'Vigilance',
      'Lifelink',
      'Haste',
      'Reach',
    ]) {
      expect(noms).toContain(nom);
    }
  });

  it('range chaque terme dans une famille, capacité par défaut', () => {
    const familles = new Set(glossary.map((k) => k.famille));
    expect(familles).toEqual(new Set(['capacite', 'action', 'mot-capacite', 'jeton']));
    expect(glossary.find((k) => k.en === 'Treasure')?.famille).toBe('jeton');
    const [sansFamille] = loadKeywordGlossary([
      { en: 'Flying', fr: 'Vol', definition: 'Une définition.', example: 'Un exemple.' },
    ]);
    expect(sansFamille?.famille).toBe('capacite');
  });

  it('n’a pas de doublon de nom français', () => {
    const noms = glossary.map((k) => k.fr.toLowerCase());
    expect(new Set(noms).size).toBe(noms.length);
  });

  // Les termes des cartes françaises, vérifiés le 23 décembre 2026 sur le texte imprimé des
  // fiches françaises de Scryfall (hors du dépôt) et dans le glossaire français de Wizards :
  // « contrecarrez » et ses formes 622 fois, « contrez » jamais ; « incitez », « incitée ».
  it('nomme les actions par le verbe imprimé sur les cartes françaises', () => {
    const terme = (en: string) => glossary.find((k) => k.en === en);
    expect(terme('Counter')).toMatchObject({ fr: 'Contrecarrer', famille: 'action' });
    expect(terme('Goad')).toMatchObject({ fr: 'Inciter', famille: 'action' });
    expect(glossary.map((k) => k.fr)).not.toContain('Contrer');
  });

  it('n’emploie « contrer » que pour dire que c’est le mot de l’oral', () => {
    const verbe = /\bcontre[rsz]\b|\bcontrée?s?\b/i;
    const fautifs = glossary.filter((k) =>
      verbe.test(`${k.definition} ${k.example}`.replace('on dit souvent « contrer »', '')),
    );
    expect(fautifs.map((k) => k.en)).toEqual([]);
  });

  it('refuse un fichier malformé', () => {
    expect(() => loadKeywordGlossary([{ en: 'Flying' }])).toThrow();
  });
});
