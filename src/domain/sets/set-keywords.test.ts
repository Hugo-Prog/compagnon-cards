import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { DEFAULT_SIGNATURE, keywordMatcher, setKeywords, signatureOf } from './set-keywords';

describe('ouverture signature', () => {
  it('lit celle de la fiche, sinon cinq couleurs', () => {
    expect(signatureOf({ ouverture: 'bd' })).toBe('bd');
    expect(signatureOf({})).toBe('cinq-couleurs');
    expect(signatureOf(undefined)).toBe(DEFAULT_SIGNATURE);
  });
});

describe('mots-clés d’une extension', () => {
  it('prend ceux de la fiche', () => {
    expect(setKeywords({ motsCles: ['Bilbo', ' Smaug '] }, 'The Hobbit')).toEqual([
      'Bilbo',
      'Smaug',
    ]);
  });

  it('sans fiche ou sans mots, garde les mots du nom sans les mots vides', () => {
    expect(setKeywords(undefined, "Marvel's Spider-Man")).toEqual(['Spider-Man']);
    expect(setKeywords({ motsCles: [] }, 'Marvel’s Spider-Man')).toEqual(['Spider-Man']);
    expect(setKeywords({}, 'The Lord of the Rings: Tales of Middle-earth')).toEqual([
      'Lord',
      'Rings',
      'Tales',
      'Middle-earth',
    ]);
    expect(setKeywords(undefined, 'Magic: The Gathering Foundations')).toEqual(['Foundations']);
    expect(setKeywords(undefined, 'La Guerre des Frères')).toEqual(['Guerre', 'Frères']);
  });
});

describe('noms qui contiennent un mot-clé', () => {
  const carte = (name: string, extra: Partial<Parameters<typeof makeCard>[0]> = {}) =>
    makeCard({ name, ...extra });

  it('reconnaît un mot entier, sans tenir compte des majuscules ni des accents', () => {
    const contient = keywordMatcher(['Spider', 'Thor', 'Éowyn']);
    expect(contient(carte('Spider-Man, Brooklyn Visionary'))).toBe(true);
    expect(contient(carte('Thor, God of Thunder'))).toBe(true);
    expect(contient(carte('Thorin, Exiled King'))).toBe(false);
    expect(contient(carte('Eowyn, Fearless Knight'))).toBe(true);
    expect(contient(carte('Arachnid Swarm'))).toBe(false);
  });

  it('reconnaît un mot composé dans l’ordre, et cherche aussi les noms imprimé et de collection', () => {
    const contient = keywordMatcher(['Peter Parker', 'Spider-Man']);
    expect(contient(carte('Peter Parker, Student'))).toBe(true);
    expect(contient(carte('Parker Peter'))).toBe(false);
    expect(contient(carte('Lorthos', { flavorName: 'Spider-Man 2099' }))).toBe(true);
    expect(contient(carte('Web Shooter', { printedName: 'Lance-toile de Spider-Man' }))).toBe(true);
  });

  it('ne reconnaît rien sans mot-clé', () => {
    expect(keywordMatcher([])(carte('Spider-Man'))).toBe(false);
    expect(keywordMatcher(['  ', '—'])(carte('Spider-Man'))).toBe(false);
  });
});
