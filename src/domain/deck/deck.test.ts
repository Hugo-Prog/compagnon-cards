import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { checkDeck } from './deck-checks';
import {
  basicLandLabel,
  deckSummary,
  deckToText,
  findSameDeck,
  sameCards,
  withCurrentDeckIds,
  type Deck,
} from './deck';
import { NO_COLORS } from './mana-base';

describe('deck', () => {
  it('nomme les terrains de base au singulier et au pluriel', () => {
    expect(basicLandLabel('R', 9)).toBe('9 Montagnes');
    expect(basicLandLabel('W', 1)).toBe('1 Plaine');
    expect(basicLandLabel('B', 3)).toBe('3 Marais');
  });

  it('écrit la liste texte, terrains de base à la fin', () => {
    const card = makeCard({ name: 'Bear', printedName: 'Ours' });
    expect(deckToText([{ card, qty: 2 }], { ...NO_COLORS, G: 8, R: 9 })).toBe(
      '2 Ours\n9 Montagne\n8 Forêt',
    );
  });

  it('écrit une carte à plusieurs faces sous son titre français', () => {
    const card = makeCard({
      name: 'Test Day // Test Night',
      faces: [
        { name: 'Test Day', printedName: 'Jour de test', typeLine: 'Creature' },
        { name: 'Test Night', printedName: 'Nuit de test', typeLine: 'Creature' },
      ],
    });
    expect(deckToText([{ card, qty: 1 }], NO_COLORS)).toBe('1 Jour de test // Nuit de test');
  });
});

describe('sameCards et findSameDeck', () => {
  const deck = (id: string, set: string, cards: Deck['cards']): Deck => ({
    schemaVersion: 1,
    id,
    name: id,
    set,
    poolIds: [],
    createdAt: new Date(2026, 11, 19),
    updatedAt: new Date(2026, 11, 19),
    cards,
    gathered: [],
    gatheredBasics: [],
  });

  it('compare les cartes, exemplaires compris, sans tenir compte de l’ordre', () => {
    const a = [
      { cardId: 'ours', qty: 2 },
      { cardId: 'loup', qty: 1 },
    ];
    expect(
      sameCards(a, [
        { cardId: 'loup', qty: 1 },
        { cardId: 'ours', qty: 2 },
      ]),
    ).toBe(true);
    expect(
      sameCards(a, [
        { cardId: 'loup', qty: 1 },
        { cardId: 'ours', qty: 1 },
        { cardId: 'ours', qty: 1 },
      ]),
    ).toBe(true);
    expect(sameCards(a, [{ cardId: 'ours', qty: 2 }])).toBe(false);
    expect(
      sameCards(a, [
        { cardId: 'ours', qty: 1 },
        { cardId: 'loup', qty: 1 },
      ]),
    ).toBe(false);
  });

  it('retrouve le deck gardé de la même extension avec les mêmes cartes', () => {
    const cartes = [{ cardId: 'ours', qty: 1 }];
    const decks = [deck('autre-ext', 'fdn', cartes), deck('le-bon', 'spm', cartes)];
    expect(findSameDeck(decks, 'spm', cartes)?.id).toBe('le-bon');
    expect(findSameDeck(decks, 'spm', [{ cardId: 'loup', qty: 1 }])).toBeUndefined();
  });
});

describe('checkDeck', () => {
  const good = {
    total: 40,
    mainColors: 2,
    creatures: 16,
    curve: [0, 2, 6, 5, 4, 2, 1],
    averageCmc: 3,
  };

  it('valide un deck dans les repères', () => {
    expect(checkDeck(good)).toEqual([
      { level: 'ok', message: 'Le deck respecte les repères de construction.' },
    ]);
  });

  it('signale moins de 40 cartes, trop de couleurs, une courbe haute et les créatures', () => {
    const checks = checkDeck({
      total: 38,
      mainColors: 3,
      creatures: 11,
      curve: [0, 0, 3, 4, 5, 4, 3],
      averageCmc: 3.6,
    });
    expect(checks.map((c) => c.level)).toEqual(['error', 'warning', 'warning', 'warning']);
    expect(checks[0]?.message).toBe('Le deck a 38 cartes : il en faut au moins 40.');
    expect(checks[2]?.message).toBe('Courbe haute : 7 cartes à 5 manas ou plus, coût moyen 3,6.');
    expect(checks[3]?.message).toBe('11 créatures : le repère est de 15 à 17.');
  });
});

describe('deckSummary', () => {
  it('donne les couleurs des sorts, leur courbe et le total, terrains à part', () => {
    const cards = [
      makeCard({ id: 'a', cmc: 2, colors: ['R'] }),
      makeCard({ id: 'b', cmc: 7, colors: ['W', 'R'] }),
      makeCard({ id: 'c', cmc: 0, colors: [], typeLine: 'Land — Gate' }),
    ];
    const summary = deckSummary(
      [
        { cardId: 'a', qty: 2 },
        { cardId: 'b', qty: 1 },
        { cardId: 'c', qty: 1 },
        { cardId: 'inconnue', qty: 3 },
      ],
      cards,
    );
    expect(summary).toEqual({ colors: ['W', 'R'], curve: [0, 0, 2, 0, 0, 0, 1], total: 7 });
  });
});

describe('withCurrentDeckIds', () => {
  const deck: Deck = {
    schemaVersion: 2,
    id: 'deck-1',
    name: 'Bleu-vert',
    set: 'tst',
    poolIds: ['lot-1'],
    createdAt: new Date(2026, 11, 19),
    updatedAt: new Date(2026, 11, 20),
    cards: [
      { cardId: 'en-sonde', qty: 1 },
      { cardId: 'ours', qty: 2 },
      { cardId: 'fr-sonde', qty: 1 },
    ],
    gathered: [
      { cardId: 'en-sonde', qty: 1 },
      { cardId: 'ours', qty: 1 },
    ],
    gatheredBasics: ['U'],
  };
  const remplaces = new Map([['en-sonde', 'fr-sonde']]);

  it('range les cartes et les cartes mises de côté sous l’identifiant d’aujourd’hui', () => {
    const courant = withCurrentDeckIds(deck, remplaces);

    expect(courant.cards).toEqual([
      { cardId: 'fr-sonde', qty: 2 },
      { cardId: 'ours', qty: 2 },
    ]);
    expect(courant.gathered).toEqual([
      { cardId: 'fr-sonde', qty: 1 },
      { cardId: 'ours', qty: 1 },
    ]);
    // Le reste du deck ne bouge pas : ni son nom, ni ses dates, ni ses terrains mis de côté.
    expect(courant).toMatchObject({
      id: 'deck-1',
      name: 'Bleu-vert',
      updatedAt: deck.updatedAt,
      gatheredBasics: ['U'],
    });
  });

  it('rend le deck lui-même quand rien ne change', () => {
    expect(withCurrentDeckIds(deck, new Map([['autre', 'x']]))).toBe(deck);
  });
});
