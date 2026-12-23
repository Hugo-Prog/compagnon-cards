import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { Card } from '../cards/card';
import {
  addKeyword,
  DEFAULT_SIGNATURE,
  effectiveKeywords,
  keywordKey,
  keywordMatcher,
  NO_KEYWORD_EDITS,
  recurringNames,
  removedKeywords,
  removeKeyword,
  restoreKeyword,
  setKeywords,
  signatureOf,
} from './set-keywords';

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

  it('cherche aussi les noms imprimés des faces, quand la carte n’en a pas d’autre', () => {
    const contient = keywordMatcher(['Araignée']);
    const recto = carte('Test Day // Test Night', {
      faces: [
        { name: 'Test Day', printedName: 'Jour de l’araignée', typeLine: 'Creature' },
        { name: 'Test Night', typeLine: 'Creature' },
      ],
    });
    expect(contient(recto)).toBe(true);
  });

  it('ne reconnaît rien sans mot-clé', () => {
    expect(keywordMatcher([])(carte('Spider-Man'))).toBe(false);
    expect(keywordMatcher(['  ', '—'])(carte('Spider-Man'))).toBe(false);
  });
});

describe('noms qui reviennent dans une extension', () => {
  let numero = 0;
  /** Une carte fictive de l'extension « tst » ; légendaire si demandé. */
  const carte = (name: string, legendaire = false, extra: Partial<Card> = {}): Card => {
    numero++;
    return makeCard({
      id: `fictive-${numero}`,
      collectorNumber: String(numero),
      name,
      typeLine: legendaire ? 'Legendary Creature — Human Hero' : 'Creature — Human',
      ...extra,
    });
  };

  it('garde un personnage légendaire qui revient dans deux cartes', () => {
    const cartes = [
      carte('Miles Morales, Ultimate Spider-Man', true),
      carte('Miles Morales, Brooklyn Kid', true),
      carte('Web Shooter'),
    ];
    expect(recurringNames(cartes)).toEqual(['Miles Morales']);
  });

  it('avec le code de l’extension, ignore les cartes des autres extensions', () => {
    const cartes = [
      carte('Kraven, Hunter', true, { set: 'spm' }),
      carte('Web Shooter', false, { set: 'spm' }),
      carte("Kraven's Last Hunt", false, { set: 'mar' }),
    ];
    expect(recurringNames(cartes)).toEqual(['Kraven']);
    expect(recurringNames(cartes, 'spm')).toEqual([]);
    expect(setKeywords(undefined, "Marvel's Spider-Man", cartes)).toEqual(['Spider-Man', 'Kraven']);
    expect(setKeywords(undefined, "Marvel's Spider-Man", cartes, 'spm')).toEqual(['Spider-Man']);
  });

  it('écarte un personnage qui ne figure que dans une carte', () => {
    expect(recurringNames([carte('Gwen Stacy, Ghost-Spider', true), carte('Web Shooter')])).toEqual(
      [],
    );
  });

  it('compte les autres cartes, légendaires ou non, qui contiennent le nom en mots entiers', () => {
    const cartes = [
      carte('Spider-Man, Brooklyn Visionary', true),
      carte('Spectacular Spider-Man'),
      carte('Thor, God of Thunder', true),
      carte('Thorin, Exiled King'),
      carte('Spiderling Swarm'),
    ];
    expect(recurringNames(cartes)).toEqual(['Spider-Man']);
  });

  it('prend le nom entier d’une légendaire sans virgule', () => {
    const cartes = [carte('Venom', true), carte('Venom’s Hunger'), carte('Symbiote Venom')];
    expect(recurringNames(cartes)).toEqual(['Venom']);
    expect(recurringNames([carte('Venom', true), carte('Venomous Bite')])).toEqual([]);
  });

  it('compare sans accents ni majuscules, et cherche aussi les noms imprimé et de collection', () => {
    const cartes = [
      carte('Éowyn, Fearless Knight', true),
      carte('EOWYN’S RESOLVE'),
      carte('Théoden, King of Rohan', true),
      carte('Lorthos', false, { flavorName: 'Theoden Rides Forth' }),
      carte('Aragorn, the Uniter', true, { printedName: 'Aragorn, le rassembleur' }),
      carte('Elendil’s Heir', false, { printedName: 'Héritier d’Aragorn' }),
    ];
    expect(recurringNames(cartes)).toEqual(['Aragorn', 'Éowyn', 'Théoden']);
  });

  it('reconnaît une légendaire à sa ligne de type imprimée en français', () => {
    const cartes = [
      carte('Bilbo, Retired Burglar', false, { printedTypeLine: 'Créature légendaire — Hobbit' }),
      carte('Bilbo’s Ring'),
    ];
    expect(recurringNames(cartes)).toEqual(['Bilbo']);
  });

  it('lit le nom et le type de la face avant d’une carte recto verso', () => {
    const cartes = [
      carte('Peter Parker // Amazing Spider-Man', false, {
        typeLine: 'Legendary Creature — Human // Legendary Creature — Spider Hero',
        layout: 'transform',
      }),
      carte('Peter Parker’s Camera'),
    ];
    expect(recurringNames(cartes)).toEqual(['Peter Parker']);
  });

  it('compte une seule fois plusieurs impressions d’une même carte, et rend chaque nom une fois', () => {
    const variante = { booster: false, borderColor: 'borderless' };
    const uneSeuleCarte = [
      carte('Gandalf, Friend of the Shire', true),
      carte('Gandalf, Friend of the Shire', true),
      carte('Gandalf, Friend of the Shire', true, variante),
    ];
    expect(recurringNames(uneSeuleCarte)).toEqual([]);
    const deuxCartes = [
      ...uneSeuleCarte,
      carte('Gandalf the White', true),
      carte('Gandalf, White Rider', true),
    ];
    expect(recurringNames(deuxCartes)).toEqual(['Gandalf']);
  });

  it('préfère les impressions des boosters, et ignore les jetons', () => {
    const horsBooster = { booster: false };
    expect(
      recurringNames([
        carte('Doctor Doom, King', true),
        carte('Doctor Doom, Ruler', true, horsBooster),
      ]),
    ).toEqual([]);
    // Sans aucune impression de booster, toutes les cartes comptent.
    expect(
      recurringNames([
        carte('Doctor Doom, King', true, horsBooster),
        carte('Doctor Doom, Ruler', true, horsBooster),
      ]),
    ).toEqual(['Doctor Doom']);
    const jeton = { layout: 'token', typeLine: 'Legendary Token Creature — Robot' };
    expect(recurringNames([carte('Ultron, Menace', true), carte('Ultron', false, jeton)])).toEqual(
      [],
    );
  });

  it('ignore les noms trop courts et les mots vides', () => {
    const cartes = [
      carte('Mo, the Small', true),
      carte('Mo’s Bag'),
      carte('Mo, Again', true),
      carte('The, Strange One', true),
      carte('The Ruins'),
      carte('Of the Wild'),
    ];
    expect(recurringNames(cartes)).toEqual([]);
  });

  it('ne rend rien pour une extension sans légendaires, ni sans cartes', () => {
    expect(recurringNames([carte('Web Shooter'), carte('Web Shooter Upgrade')])).toEqual([]);
    expect(recurringNames([])).toEqual([]);
  });

  it('est déterministe : du nom le plus fréquent au moins fréquent, puis alphabétique', () => {
    const cartes = [
      carte('Venom, Lethal Protector', true),
      carte('Venom, Eddie’s Partner', true),
      carte('Carnage, Red Terror', true),
      carte('Carnage Unleashed'),
      carte('Spider-Man, Hero', true),
      carte('Spider-Man, Friend', true),
      carte('Spider-Man vs. Venom'),
    ];
    expect(recurringNames(cartes)).toEqual(['Spider-Man', 'Venom', 'Carnage']);
    expect(recurringNames([...cartes].reverse())).toEqual(['Spider-Man', 'Venom', 'Carnage']);
  });

  it('s’ajoute aux mots de la fiche ou du nom, sans doublon', () => {
    const cartes = [
      carte('Miles Morales, Ultimate Spider-Man', true),
      carte('Miles Morales, Brooklyn Kid', true),
      carte('Spider-Man, Brooklyn Visionary', true),
      carte('Spectacular Spider-Man'),
    ];
    expect(setKeywords(undefined, "Marvel's Spider-Man", cartes)).toEqual([
      'Spider-Man',
      'Miles Morales',
    ]);
    expect(setKeywords({ motsCles: ['Peter Parker', 'miles morales'] }, 'SPM', cartes)).toEqual([
      'Peter Parker',
      'miles morales',
      'Spider-Man',
    ]);
    // Sans cartes, rien ne change.
    expect(setKeywords(undefined, "Marvel's Spider-Man")).toEqual(['Spider-Man']);
  });
});

describe('mots-clés effectifs : ce que la personne a ajouté et retiré', () => {
  const auto = ['Spider-Man', 'Miles Morales', 'Éowyn'];

  it('sans changement, rend les mots trouvés automatiquement', () => {
    expect(effectiveKeywords(auto)).toEqual(auto);
    expect(effectiveKeywords(auto, NO_KEYWORD_EDITS)).toEqual(auto);
  });

  it('retire les mots retirés et ajoute les mots ajoutés à la suite', () => {
    expect(
      effectiveKeywords(auto, { added: ['Spider-Ham', ' Mary Jane '], removed: ['Miles Morales'] }),
    ).toEqual(['Spider-Man', 'Éowyn', 'Spider-Ham', 'Mary Jane']);
  });

  it('compare sans accents, majuscules ni ponctuation, et ne garde un mot qu’une fois', () => {
    expect(keywordKey('  SPIDER man ')).toBe(keywordKey('Spider-Man'));
    expect(
      effectiveKeywords(auto, { added: ['spider man', 'eowyn', 'Venom', 'VENOM'], removed: [] }),
    ).toEqual(['Spider-Man', 'Miles Morales', 'Éowyn', 'Venom']);
    expect(effectiveKeywords(auto, { added: [], removed: ['EOWYN', 'spider man'] })).toEqual([
      'Miles Morales',
    ]);
  });

  it('ignore un mot ajouté vide, et un mot retiré qui n’est plus trouvé', () => {
    expect(effectiveKeywords(auto, { added: ['', '  ', '—'], removed: ['Venom'] })).toEqual(auto);
  });

  it('garde un mot ajouté même si le même mot, trouvé plus tard, est aussi retiré', () => {
    // Le mot retiré ne vise que les mots trouvés automatiquement.
    expect(effectiveKeywords(['Venom'], { added: ['Venom'], removed: ['Venom'] })).toEqual([
      'Venom',
    ]);
  });

  it('liste les mots trouvés puis retirés, tels qu’ils ont été trouvés', () => {
    expect(removedKeywords(auto, { added: [], removed: ['eowyn', 'Venom'] })).toEqual(['Éowyn']);
    expect(removedKeywords(auto, NO_KEYWORD_EDITS)).toEqual([]);
  });
});

describe('ajouter, retirer et remettre un mot-clé', () => {
  const auto = ['Spider-Man', 'Marvel'];

  it('ajoute un mot nouveau, sans les espaces autour', () => {
    expect(addKeyword(auto, NO_KEYWORD_EDITS, '  Mary Jane ')).toEqual({
      edits: { added: ['Mary Jane'], removed: [] },
      outcome: 'added',
    });
  });

  it('refuse un mot vide ou fait de seule ponctuation', () => {
    for (const mot of ['', '   ', '—', '?!']) {
      expect(addKeyword(auto, NO_KEYWORD_EDITS, mot)).toEqual({
        edits: NO_KEYWORD_EDITS,
        outcome: 'empty',
      });
    }
  });

  it('refuse un doublon, d’un mot trouvé comme d’un mot ajouté, accents et majuscules à part', () => {
    const edits = { added: ['Éowyn'], removed: [] };
    expect(addKeyword(auto, edits, 'spider man')).toEqual({ edits, outcome: 'duplicate' });
    expect(addKeyword(auto, edits, 'EOWYN')).toEqual({ edits, outcome: 'duplicate' });
  });

  it('remet un mot trouvé puis retiré, au lieu de l’ajouter une seconde fois', () => {
    expect(addKeyword(auto, { added: [], removed: ['Marvel'] }, 'marvel')).toEqual({
      edits: { added: [], removed: [] },
      outcome: 'restored',
    });
  });

  it('retire un mot ajouté sans laisser de trace, et un mot trouvé en le gardant de côté', () => {
    const edits = { added: ['Mary Jane'], removed: [] };
    expect(removeKeyword(auto, edits, 'mary jane')).toEqual({ added: [], removed: [] });
    expect(removeKeyword(auto, edits, 'Marvel')).toEqual({
      added: ['Mary Jane'],
      removed: ['Marvel'],
    });
  });

  it('ne retire pas deux fois le même mot, et ignore un mot inconnu', () => {
    const edits = { added: [], removed: ['Marvel'] };
    expect(removeKeyword(auto, edits, 'MARVEL')).toEqual(edits);
    expect(removeKeyword(auto, edits, 'Venom')).toEqual(edits);
  });

  it('remet un mot retiré', () => {
    expect(
      restoreKeyword({ added: ['Venom'], removed: ['Marvel', 'Spider-Man'] }, 'marvel'),
    ).toEqual({ added: ['Venom'], removed: ['Spider-Man'] });
  });

  it('un mot retiré puis remis redonne les mots de départ', () => {
    const retire = removeKeyword(auto, NO_KEYWORD_EDITS, 'Marvel');
    expect(effectiveKeywords(auto, retire)).toEqual(['Spider-Man']);
    expect(effectiveKeywords(auto, restoreKeyword(retire, 'Marvel'))).toEqual(auto);
  });
});
