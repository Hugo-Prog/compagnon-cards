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

  it('refuse un fichier malformé', () => {
    expect(() => loadKeywordGlossary([{ en: 'Flying' }])).toThrow();
  });
});
