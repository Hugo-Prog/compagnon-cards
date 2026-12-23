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

  // Même contrôle, hors du dépôt, pour chaque terme : parmi les fiches françaises qui portent
  // le mot-clé, combien impriment le terme du lexique ? Douze ne l'imprimaient presque jamais
  // (« Garde » pour Ward : aucune fiche sur 271, « Parade » : 270). À rejouer à chaque ajout.
  it('nomme chaque capacité par le terme imprimé sur les cartes françaises', () => {
    const imprimes: Record<string, string> = {
      Ward: 'Parade',
      Landfall: 'Toucheterre',
      Raid: 'Saccage',
      Morbid: 'Morbidité',
      Crew: 'Pilotage',
      Dash: 'Précipitation',
      Escape: 'Échappée',
      Foretell: 'Prédiction',
      Storm: 'Déluge',
      Kicker: 'Kick',
      Surveil: 'Surveiller',
      Adapt: 'Adapter',
    };
    const lexique = Object.fromEntries(glossary.map((k) => [k.en, k.fr]));
    expect(Object.fromEntries(Object.keys(imprimes).map((en) => [en, lexique[en]]))).toEqual(
      imprimes,
    );
  });

  it('ne garde aucun des anciens noms, ni comme terme ni dans les définitions', () => {
    // « Présage » est en plus le mot imprimé d'une autre mécanique : il ne nomme rien ici.
    const anciens = new Set([
      'accostage',
      'équipage',
      'ruée',
      'évasion',
      'présage',
      'tempête',
      'kicker',
      'morbide',
      'surveillance',
      'adaptation',
      'raid',
    ]);
    const mots = (texte: string) => texte.toLowerCase().split(/[^\p{L}]+/u);
    const fautifs = glossary.filter(
      (k) =>
        mots(`${k.fr} ${k.definition} ${k.example}`).some((mot) => anciens.has(mot)) ||
        k.fr === 'Garde',
    );
    expect(fautifs.map((k) => k.en)).toEqual([]);
    expect(glossary.find((k) => k.en === 'Ward')?.example).toContain('Parade {2}');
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
