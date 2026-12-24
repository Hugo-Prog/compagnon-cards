import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { Card } from './card';
import { arrivalTurn, canRotate, readingTurn } from './card-orientation';

const moities = (typeLine: string) => [
  { name: 'Gauche', typeLine },
  { name: 'Droite', typeLine },
];

/** Une bataille fictive, décrite comme Scryfall décrit les siennes : une carte `transform`. */
const bataille = (autres: Partial<Card> = {}): Card =>
  makeCard({
    layout: 'transform',
    name: 'Siège de test // Vainqueur de test',
    typeLine: 'Battle — Siege // Creature — Bear',
    faces: [
      { name: 'Siège de test', typeLine: 'Battle — Siege', defense: '4' },
      { name: 'Vainqueur de test', typeLine: 'Creature — Bear', power: '4', toughness: '4' },
    ],
    ...autres,
  });

describe('sens d’une carte', () => {
  it('laisse tourner toutes les cartes d’art, sans leur connaître de sens de lecture', () => {
    const art = makeCard({ layout: 'art_series', typeLine: 'Card // Card', keywords: [] });
    // Leur sens change d'une extension à l'autre, et un tiers sont en portrait : pas de sens connu.
    expect(readingTurn(art)).toBeUndefined();
    expect(canRotate(art)).toBe(true);
    // Aucun autre champ ne compte : ni l'extension, ni l'illustration intégrale, ni la bordure.
    for (const autres of [
      { set: 'ahob' },
      { set: 'atrk' },
      { fullArt: true },
      { borderColor: 'borderless' },
      { frame: 'future' },
    ]) {
      expect(readingTurn({ ...art, ...autres })).toBeUndefined();
      expect(canRotate({ ...art, ...autres })).toBe(true);
      expect(canRotate(makeCard(autres))).toBe(false);
    }
    // Même dans une extension d'essai : la règle des cartes d'essai ne vaut pas pour elles.
    expect(canRotate({ ...art, set: 'cmb1' })).toBe(true);
  });

  it('laisse tourner une carte « flip », dont la seconde moitié se lit après un demi-tour', () => {
    // Comme Scryfall décrit les siennes : une seule image, deux moitiés sans image propre.
    const flip = makeCard({
      layout: 'flip',
      name: 'Élève de test // Maître de test',
      typeLine: 'Creature — Human Monk // Legendary Creature — Spirit',
      faces: [
        { name: 'Élève de test', typeLine: 'Creature — Human Monk' },
        { name: 'Maître de test', typeLine: 'Legendary Creature — Spirit' },
      ],
      keywords: [],
    });
    expect(canRotate(flip)).toBe(true);
    expect(canRotate(flip, 1)).toBe(true);
    // Un demi-tour n'est pas un sens de lecture d'un quart de tour : la carte arrive droite.
    expect(readingTurn(flip)).toBeUndefined();
    expect(readingTurn(flip, 1)).toBeUndefined();
    // Gardée sans ses faces, ou jeton de rôle à deux moitiés : la disposition seule compte.
    expect(canRotate({ ...flip, faces: undefined })).toBe(true);
    expect(canRotate({ ...flip, typeLine: 'Token Enchantment — Aura Role' })).toBe(true);
    expect(canRotate({ ...flip, set: 'unk' })).toBe(true);
  });

  it('tourne vers la droite les cartes partagées, les pièces et les plans', () => {
    const partagee = makeCard({ layout: 'split', typeLine: 'Instant // Sorcery', keywords: [] });
    const fusion = makeCard({
      layout: 'split',
      typeLine: 'Instant // Instant',
      keywords: ['Fuse'],
    });
    const piece = makeCard({
      layout: 'split',
      typeLine: 'Enchantment — Room // Enchantment — Room',
      faces: moities('Enchantment — Room'),
      keywords: [],
    });
    const plan = makeCard({ layout: 'planar', typeLine: 'Plane — Test', keywords: [] });
    const phenomene = makeCard({ layout: 'planar', typeLine: 'Phenomenon', keywords: [] });
    for (const carte of [partagee, fusion, piece, plan, phenomene]) {
      expect(readingTurn(carte)).toBe('horaire');
      expect(canRotate(carte)).toBe(true);
    }
  });

  it('tourne vers la gauche une carte à « Aftermath », dont la moitié du bas est couchée à l’envers des autres', () => {
    const aftermath = makeCard({
      layout: 'split',
      typeLine: 'Instant // Sorcery',
      keywords: ['Aftermath'],
    });
    expect(readingTurn(aftermath)).toBe('antihoraire');
    // Le mot-clé seul ne suffit pas : il faut la disposition partagée.
    expect(readingTurn(makeCard({ keywords: ['Aftermath'] }))).toBeUndefined();
  });

  it('sur un téléphone couché, une carte à « Aftermath » de papier arrive droite, les autres dans leur sens', () => {
    const partagee = (set: string, keywords: string[]) =>
      makeCard({ set, layout: 'split', typeLine: 'Instant // Sorcery', keywords });
    for (const set of ['akh', 'hou', 'mh2', 'ncc', 'sld']) {
      const aftermath = partagee(set, ['Aftermath']);
      expect(arrivalTurn(aftermath)).toBeUndefined();
      // Elle se tourne toujours : ses boutons couchent la seconde moitié.
      expect(canRotate(aftermath)).toBe(true);
    }
    expect(arrivalTurn(partagee('akr', ['Aftermath']))).toBeUndefined();
    // Magic Online : dessinée comme une carte partagée ordinaire, elle arrive couchée.
    expect(arrivalTurn(partagee('prm', ['Aftermath']))).toBe('horaire');
    expect(arrivalTurn(partagee('akh', ['Fuse']))).toBe('horaire');
    expect(arrivalTurn(makeCard({ layout: 'planar', typeLine: 'Plane — Test' }))).toBe('horaire');
    // La face avant d'une bataille, pas son verso.
    const bataille = makeCard({ layout: 'battle', typeLine: 'Battle — Siege' });
    expect(arrivalTurn(bataille)).toBe('horaire');
    expect(arrivalTurn(bataille, 1)).toBeUndefined();
    expect(arrivalTurn(makeCard({ layout: 'art_series' }))).toBeUndefined();
    expect(arrivalTurn(makeCard({ layout: 'flip' }))).toBeUndefined();
  });

  it('suit le dessin des impressions numériques d’une carte à « Aftermath »', () => {
    const aftermath = (set: string) =>
      makeCard({ set, layout: 'split', typeLine: 'Instant // Sorcery', keywords: ['Aftermath'] });
    // Arena (« Amonkhet Remastered ») : les deux moitiés sont droites, rien à tourner.
    expect(readingTurn(aftermath('akr'))).toBeUndefined();
    expect(canRotate(aftermath('akr'))).toBe(false);
    // Magic Online : dessinée comme une carte partagée ordinaire, haut à gauche.
    expect(readingTurn(aftermath('prm'))).toBe('horaire');
    expect(readingTurn(aftermath('PRM'))).toBe('horaire');
    // Le papier, quelle que soit l'extension : vers la gauche.
    for (const set of ['akh', 'hou', 'mh2', 'ncc', 'sld']) {
      expect(readingTurn(aftermath(set))).toBe('antihoraire');
    }
    // L'exception ne vaut que pour « Aftermath » : une carte partagée ordinaire de ces
    // extensions se lit haut à gauche, comme les autres.
    for (const set of ['akr', 'prm']) {
      const partagee = makeCard({ set, layout: 'split', typeLine: 'Instant // Sorcery' });
      expect(readingTurn(partagee)).toBe('horaire');
    }
  });

  it('tourne la face avant d’une bataille, pas son verso en portrait', () => {
    // Les batailles réelles sont des cartes `transform` : seul le type de la face avant le dit.
    expect(readingTurn(bataille())).toBe('horaire');
    expect(readingTurn(bataille(), 0)).toBe('horaire');
    expect(readingTurn(bataille(), 1)).toBeUndefined();
    expect(canRotate(bataille())).toBe(true);
    expect(canRotate(bataille(), 0)).toBe(true);
    expect(canRotate(bataille(), 1)).toBe(false);
    // La disposition `battle` de la documentation de Scryfall, si elle sert un jour.
    const future = makeCard({ layout: 'battle', typeLine: 'Battle — Siege', keywords: [] });
    expect(readingTurn(future)).toBe('horaire');
    expect(readingTurn(future, 1)).toBeUndefined();
    // Une bataille gardée sans ses faces : la ligne de type de la carte, avant « // ».
    expect(readingTurn(bataille({ faces: undefined }))).toBe('horaire');
    // « Battle » au verso seulement, ou dans un mot plus long : ce n'est pas une bataille.
    const verso = makeCard({
      layout: 'transform',
      typeLine: 'Creature — Bear // Battle — Siege',
      faces: [
        { name: 'Ours', typeLine: 'Creature — Bear' },
        { name: 'Siège', typeLine: 'Battle — Siege' },
      ],
    });
    expect(readingTurn(verso)).toBeUndefined();
    expect(readingTurn(makeCard({ typeLine: 'Creature — Battlemage' }))).toBeUndefined();
  });

  describe('cartes imprimées en portrait que leur disposition ferait coucher', () => {
    const faces = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        name: `Moitié ${String(i + 1)}`,
        typeLine: 'Instant',
      }));
    const partagee = (autres: Partial<Card> = {}): Card =>
      makeCard({
        layout: 'split',
        typeLine: 'Instant // Instant',
        faces: faces(2),
        keywords: [],
        ...autres,
      });

    it.each(['cmb1', 'cmb2', 'unk', 'CMB1'])(
      'laisse en portrait les cartes partagées et les batailles de l’extension d’essai « %s »',
      (set) => {
        // Les cartes d'essai sont dessinées droites, les moitiés l'une sous l'autre.
        for (const carte of [
          partagee({ set }),
          partagee({ set, keywords: ['Fuse'] }),
          partagee({ set, keywords: ['Aftermath'] }),
          bataille({ set }),
          makeCard({ set, layout: 'normal', typeLine: 'Battle — Siege', keywords: [] }),
        ]) {
          expect(readingTurn(carte)).toBeUndefined();
          expect(readingTurn(carte, 1)).toBeUndefined();
          expect(canRotate(carte)).toBe(false);
        }
      },
    );

    it('couche toujours un plan, même venu d’une extension d’essai', () => {
      for (const set of ['unk', 'ounk', 'cmb1']) {
        const plan = makeCard({ set, layout: 'planar', typeLine: 'Plane — Test', keywords: [] });
        expect(readingTurn(plan)).toBe('horaire');
      }
    });

    it('ne tient pour extension d’essai que celles de la liste', () => {
      for (const set of ['mb2', 'ounk', 'cmb', 'unknown', 'tst']) {
        expect(readingTurn(partagee({ set }))).toBe('horaire');
        expect(readingTurn(bataille({ set }))).toBe('horaire');
      }
    });

    it('laisse en portrait une carte « partagée » qui n’a pas exactement deux moitiés', () => {
      // Trois moitiés (une carte d'essai hors des extensions d'essai) ou cinq : dessinées droites.
      for (const n of [1, 3, 5]) {
        expect(readingTurn(partagee({ faces: faces(n) }))).toBeUndefined();
        expect(canRotate(partagee({ faces: faces(n) }))).toBe(false);
        expect(readingTurn(partagee({ faces: faces(n), keywords: ['Aftermath'] }))).toBeUndefined();
      }
      // Deux moitiés, ou des moitiés que la carte gardée ne dit pas : une carte partagée ordinaire.
      expect(readingTurn(partagee())).toBe('horaire');
      expect(readingTurn(partagee({ faces: undefined }))).toBe('horaire');
      expect(readingTurn(partagee({ faces: undefined, keywords: ['Aftermath'] }))).toBe(
        'antihoraire',
      );
    });
  });

  it.each([
    'normal',
    'transform',
    'modal_dfc',
    'meld',
    'reversible_card',
    'adventure',
    'prepare',
    'saga',
    'class',
    'case',
    'leveler',
    'mutate',
    'prototype',
    'scheme',
    'vanguard',
    'token',
    'double_faced_token',
    'emblem',
    'host',
    'augment',
    'front_card',
  ])('laisse en portrait une carte de disposition « %s »', (layout) => {
    const carte = makeCard({ layout });
    expect(readingTurn(carte)).toBeUndefined();
    expect(canRotate(carte)).toBe(false);
  });
});
