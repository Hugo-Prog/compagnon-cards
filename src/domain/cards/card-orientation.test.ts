import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { Card } from './card';
import { canRotate, quarterTurn } from './card-orientation';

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
  it('tourne toutes les cartes d’art d’un quart de tour vers la droite', () => {
    const art = makeCard({ layout: 'art_series', typeLine: 'Card // Card', keywords: [] });
    expect(quarterTurn(art)).toBe('horaire');
    expect(canRotate(art)).toBe(true);
    // Aucun autre champ ne compte : ni l'illustration intégrale, ni la bordure, ni le cadre.
    for (const autres of [{ fullArt: true }, { borderColor: 'borderless' }, { frame: 'future' }]) {
      expect(quarterTurn({ ...art, ...autres })).toBe('horaire');
      expect(quarterTurn(makeCard(autres))).toBeUndefined();
    }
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
      expect(quarterTurn(carte)).toBe('horaire');
      expect(canRotate(carte)).toBe(true);
    }
  });

  it('tourne vers la gauche une carte à « Aftermath », dont la moitié du bas est couchée à l’envers des autres', () => {
    const aftermath = makeCard({
      layout: 'split',
      typeLine: 'Instant // Sorcery',
      keywords: ['Aftermath'],
    });
    expect(quarterTurn(aftermath)).toBe('antihoraire');
    // Le mot-clé seul ne suffit pas : il faut la disposition partagée.
    expect(quarterTurn(makeCard({ keywords: ['Aftermath'] }))).toBeUndefined();
  });

  it('suit le dessin des impressions numériques d’une carte à « Aftermath »', () => {
    const aftermath = (set: string) =>
      makeCard({ set, layout: 'split', typeLine: 'Instant // Sorcery', keywords: ['Aftermath'] });
    // Arena (« Amonkhet Remastered ») : les deux moitiés sont droites, rien à tourner.
    expect(quarterTurn(aftermath('akr'))).toBeUndefined();
    expect(canRotate(aftermath('akr'))).toBe(false);
    // Magic Online : dessinée comme une carte partagée ordinaire, haut à gauche.
    expect(quarterTurn(aftermath('prm'))).toBe('horaire');
    expect(quarterTurn(aftermath('PRM'))).toBe('horaire');
    // Le papier, quelle que soit l'extension : vers la gauche.
    for (const set of ['akh', 'hou', 'mh2', 'ncc', 'sld']) {
      expect(quarterTurn(aftermath(set))).toBe('antihoraire');
    }
    // L'exception ne vaut que pour « Aftermath » : une carte partagée ordinaire de ces
    // extensions se lit haut à gauche, comme les autres.
    for (const set of ['akr', 'prm']) {
      const partagee = makeCard({ set, layout: 'split', typeLine: 'Instant // Sorcery' });
      expect(quarterTurn(partagee)).toBe('horaire');
    }
  });

  it('tourne la face avant d’une bataille, pas son verso en portrait', () => {
    // Les batailles réelles sont des cartes `transform` : seul le type de la face avant le dit.
    expect(quarterTurn(bataille())).toBe('horaire');
    expect(quarterTurn(bataille(), 0)).toBe('horaire');
    expect(quarterTurn(bataille(), 1)).toBeUndefined();
    expect(canRotate(bataille())).toBe(true);
    // La disposition `battle` de la documentation de Scryfall, si elle sert un jour.
    const future = makeCard({ layout: 'battle', typeLine: 'Battle — Siege', keywords: [] });
    expect(quarterTurn(future)).toBe('horaire');
    expect(quarterTurn(future, 1)).toBeUndefined();
    // Une bataille gardée sans ses faces : la ligne de type de la carte, avant « // ».
    expect(quarterTurn(bataille({ faces: undefined }))).toBe('horaire');
    // « Battle » au verso seulement, ou dans un mot plus long : ce n'est pas une bataille.
    const verso = makeCard({
      layout: 'transform',
      typeLine: 'Creature — Bear // Battle — Siege',
      faces: [
        { name: 'Ours', typeLine: 'Creature — Bear' },
        { name: 'Siège', typeLine: 'Battle — Siege' },
      ],
    });
    expect(quarterTurn(verso)).toBeUndefined();
    expect(quarterTurn(makeCard({ typeLine: 'Creature — Battlemage' }))).toBeUndefined();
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
    'flip',
    'token',
    'double_faced_token',
    'emblem',
    'host',
    'augment',
    'front_card',
  ])('laisse en portrait une carte de disposition « %s »', (layout) => {
    const carte = makeCard({ layout });
    expect(quarterTurn(carte)).toBeUndefined();
    expect(canRotate(carte)).toBe(false);
  });
});
