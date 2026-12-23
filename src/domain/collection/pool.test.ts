import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  colorGroupOf,
  countByColorGroup,
  extraSetsOf,
  findByCollectorNumber,
  parseCollectorInput,
  withExtraSet,
  withoutExtraSet,
  mergeEntries,
  normalizeCollectorNumber,
  poolSize,
  sameContents,
  ownedPools,
  quantityOf,
  replacedCardIds,
  resolvePool,
  searchByName,
  toTextList,
  withAdded,
  withCurrentIds,
  withQuantity,
  groupPoolsBySet,
  POOL_SCHEMA_VERSION,
  type Pool,
} from './pool';

const ours = makeCard({
  id: 'ours',
  collectorNumber: '12',
  name: 'Test Bear',
  printedName: 'Ours de test',
  colors: ['G'],
  cmc: 2,
});
const eclair = makeCard({
  id: 'eclair',
  collectorNumber: '7',
  name: 'Bolt',
  printedName: 'Éclair',
  colors: ['R'],
  cmc: 1,
});
const ange = makeCard({ id: 'ange', collectorNumber: '3', name: 'Angel', colors: ['W'], cmc: 5 });
const golem = makeCard({ id: 'golem', collectorNumber: '250', name: 'Golem', colors: [], cmc: 4 });
const hybride = makeCard({
  id: 'hybride',
  collectorNumber: '200',
  name: 'Hybrid',
  colors: ['R', 'G'],
  cmc: 3,
});
const cartes = [ours, eclair, ange, golem, hybride];

describe('quantités', () => {
  it('ajoute, cumule et retire des exemplaires', () => {
    let lot = withAdded([], 'ours');
    lot = withAdded(lot, 'eclair', 2);
    lot = withAdded(lot, 'ours');
    expect(lot).toEqual([
      { cardId: 'ours', qty: 2 },
      { cardId: 'eclair', qty: 2 },
    ]);
    expect(poolSize(lot)).toBe(4);
    expect(quantityOf(lot, 'ours')).toBe(2);
    expect(quantityOf(lot, 'absente')).toBe(0);

    expect(withQuantity(lot, 'ours', 0)).toEqual([{ cardId: 'eclair', qty: 2 }]);
    expect(withQuantity(lot, 'eclair', 5)).toEqual([
      { cardId: 'ours', qty: 2 },
      { cardId: 'eclair', qty: 5 },
    ]);
  });

  it('ignore une quantité négative ou décimale', () => {
    expect(withQuantity([], 'ours', -3)).toEqual([]);
    expect(withQuantity([], 'ours', 2.7)).toEqual([{ cardId: 'ours', qty: 2 }]);
  });

  it('réunit plusieurs lots en une collection', () => {
    expect(
      mergeEntries([
        [{ cardId: 'ours', qty: 1 }],
        [
          { cardId: 'ours', qty: 2 },
          { cardId: 'eclair', qty: 1 },
        ],
      ]),
    ).toEqual([
      { cardId: 'ours', qty: 3 },
      { cardId: 'eclair', qty: 1 },
    ]);
  });
});

describe('même contenu', () => {
  it('compare les cartes et leurs quantités, quel que soit l’ordre ou le découpage', () => {
    const a = [
      { cardId: 'x', qty: 2 },
      { cardId: 'y', qty: 1 },
    ];
    expect(
      sameContents(a, [
        { cardId: 'y', qty: 1 },
        { cardId: 'x', qty: 1 },
        { cardId: 'x', qty: 1 },
      ]),
    ).toBe(true);
    expect(sameContents(a, [{ cardId: 'x', qty: 2 }])).toBe(false);
    expect(sameContents(a, [...a, { cardId: 'z', qty: 1 }])).toBe(false);
    expect(sameContents([], [])).toBe(true);
  });
});

describe('saisie', () => {
  it('comprend le numéro tel qu’il est tapé ou imprimé', () => {
    expect(normalizeCollectorNumber(' 012 ')).toBe('12');
    expect(normalizeCollectorNumber('12/286')).toBe('12');
    expect(normalizeCollectorNumber('0')).toBe('0');
    expect(normalizeCollectorNumber('123A')).toBe('123a');
    expect(normalizeCollectorNumber('')).toBe('');
  });

  it('trouve une carte par son numéro', () => {
    expect(findByCollectorNumber(cartes, '012')).toBe(ours);
    expect(findByCollectorNumber(cartes, '250/286')).toBe(golem);
    expect(findByCollectorNumber(cartes, '999')).toBeUndefined();
    expect(findByCollectorNumber(cartes, '  ')).toBeUndefined();
  });

  it('cherche par nom français ou anglais, sans accents', () => {
    expect(searchByName(cartes, 'eclair')).toEqual([eclair]);
    expect(searchByName(cartes, 'bear')).toEqual([ours]);
    expect(searchByName(cartes, '')).toEqual([]);
    expect(searchByName(cartes, 'e', 2)).toHaveLength(2);
  });

  it('cherche aussi dans les noms des faces', () => {
    const recto = makeCard({
      id: 'rv',
      name: 'Day // Night',
      faces: [
        { name: 'Day', typeLine: 'Creature' },
        { name: 'Night', printedName: 'Nuit', typeLine: 'Creature' },
      ],
    });
    expect(searchByName([recto], 'nuit')).toEqual([recto]);
  });

  it('cherche et liste une carte à plusieurs faces sous son titre français', () => {
    const recto = makeCard({
      id: 'rv',
      name: 'Test Day // Test Night',
      faces: [
        { name: 'Test Day', printedName: 'Jour de test', typeLine: 'Creature' },
        { name: 'Test Night', printedName: 'Nuit de test', typeLine: 'Creature' },
      ],
    });
    // Le titre que la galerie affiche se retrouve en le tapant tel quel.
    expect(searchByName([recto], 'jour de test // nuit')).toEqual([recto]);
    expect(toTextList(resolvePool([{ cardId: 'rv', qty: 2 }], [recto]))).toBe(
      '2 Jour de test // Nuit de test',
    );
  });
});

describe('affichage du lot', () => {
  const lot = [
    { cardId: 'golem', qty: 1 },
    { cardId: 'ours', qty: 2 },
    { cardId: 'hybride', qty: 1 },
    { cardId: 'eclair', qty: 3 },
    { cardId: 'ange', qty: 1 },
    { cardId: 'inconnue', qty: 1 },
  ];

  it('trie par couleur, puis coût, et ignore les cartes inconnues', () => {
    expect(resolvePool(lot, cartes).map((p) => p.card.id)).toEqual([
      'ange',
      'eclair',
      'ours',
      'hybride',
      'golem',
    ]);
  });

  it('compte les cartes par couleur', () => {
    expect(countByColorGroup(resolvePool(lot, cartes))).toEqual({
      W: 1,
      R: 3,
      G: 2,
      multicolor: 1,
      colorless: 1,
    });
    expect(colorGroupOf(hybride)).toBe('multicolor');
    expect(colorGroupOf(makeCard({ layout: 'token', typeLine: 'Token Creature — Spider' }))).toBe(
      'token',
    );
  });

  it('écrit la liste texte « quantité nom »', () => {
    expect(toTextList(resolvePool(lot, cartes))).toBe(
      '1 Angel\n3 Éclair\n2 Ours de test\n1 Hybrid\n1 Golem',
    );
  });

  it('départage deux cartes de même couleur et même coût par numéro', () => {
    const a = makeCard({ id: 'a', collectorNumber: '10', colors: ['G'], cmc: 2 });
    const b = makeCard({ id: 'b', collectorNumber: '9', colors: ['G'], cmc: 2 });
    const entries = [
      { cardId: 'a', qty: 1 },
      { cardId: 'b', qty: 1 },
    ];
    expect(resolvePool(entries, [a, b]).map((p) => p.card.id)).toEqual(['b', 'a']);
  });

  it('trouve une carte bonus par le code de son extension, l’extension principale sinon', () => {
    const principale = makeCard({ id: 'p', set: 'tst', collectorNumber: '12' });
    const bonus = makeCard({ id: 'b', set: 'bon', collectorNumber: '12' });
    const cartes = [bonus, principale];

    expect(findByCollectorNumber(cartes, '12', 'tst')).toBe(principale);
    expect(findByCollectorNumber(cartes, 'BON 12', 'tst')).toBe(bonus);
    expect(findByCollectorNumber(cartes, 'bon-012', 'tst')).toBe(bonus);
    expect(findByCollectorNumber(cartes, 'xyz 12', 'tst')).toBeUndefined();
    expect(findByCollectorNumber(cartes, 'bon ', 'tst')).toBeUndefined();
  });

  it('trouve une carte par son nom de collection', () => {
    const pieuvre = makeCard({ id: 'p', name: 'Tide Lord', flavorName: 'Pieuvre armée' });
    expect(searchByName([pieuvre], 'pieuvre arm')).toEqual([pieuvre]);
  });

  it('gère les extensions complémentaires d’un lot', () => {
    const lot = { set: 'spm', extraSets: ['mar'] };
    expect(withExtraSet(lot, ' SPG ')).toEqual(['mar', 'spg']);
    expect(withExtraSet(lot, 'spm')).toBe(lot.extraSets);
    expect(withExtraSet(lot, '')).toBe(lot.extraSets);
    expect(withoutExtraSet(lot, 'MAR')).toEqual([]);
    expect(extraSetsOf([{ extraSets: ['spg', 'mar'] }, { extraSets: ['mar'] }])).toEqual([
      'mar',
      'spg',
    ]);
  });

  it('sépare le code d’extension du numéro', () => {
    expect(parseCollectorInput('MAR 012')).toEqual({ set: 'mar', number: '12' });
    expect(parseCollectorInput('12')).toEqual({ number: '12' });
  });
});

describe('groupPoolsBySet', () => {
  const lot = (id: string, set: string, jour: number, cartes: number): Pool => ({
    schemaVersion: POOL_SCHEMA_VERSION,
    id,
    name: id,
    set,
    extraSets: [],
    origin: 'real',
    createdAt: new Date(2026, 11, jour),
    updatedAt: new Date(2026, 11, jour),
    cards: [{ cardId: `${id}-carte`, qty: cartes }],
  });

  it('range les lots par extension, l’extension touchée en dernier d’abord', () => {
    const groupes = groupPoolsBySet([
      lot('a1', 'aaa', 2, 10),
      lot('b1', 'bbb', 14, 40),
      lot('a2', 'aaa', 5, 20),
      lot('b2', 'bbb', 19, 5),
    ]);
    expect(groupes.map((g) => g.set)).toEqual(['bbb', 'aaa']);
    expect(groupes[0]).toMatchObject({ total: 45, updatedAt: new Date(2026, 11, 19) });
    expect(groupes[0]?.pools.map((p) => p.id)).toEqual(['b2', 'b1']);
    expect(groupes[1]?.pools.map((p) => p.id)).toEqual(['a2', 'a1']);
    expect(groupPoolsBySet([])).toEqual([]);
  });

  it('garde les lots simulés dans la liste, sans compter leurs cartes comme possédées', () => {
    const simule: Pool = { ...lot('s1', 'aaa', 9, 84), origin: 'virtual', seed: 'g' };
    const groupes = groupPoolsBySet([lot('a1', 'aaa', 2, 10), simule]);
    expect(groupes[0]?.pools.map((p) => p.id)).toEqual(['s1', 'a1']);
    expect(groupes[0]?.total).toBe(10);
    expect(ownedPools([simule, lot('a1', 'aaa', 2, 10)]).map((p) => p.id)).toEqual(['a1']);
  });
});

describe('numéro à signe final (« 177† »)', () => {
  // La forme d'un cas réel : la carte n'existe en français que sous « 177† », et l'extension
  // bonus a elle aussi un n° 177.
  const sonde = makeCard({ id: 'fr-sonde', set: 'tst', collectorNumber: '177†', lang: 'fr' });
  const voisine = makeCard({ id: 'fr-voisine', set: 'tst', collectorNumber: '176', lang: 'fr' });
  const bonus = makeCard({ id: 'bonus-177', set: 'bon', collectorNumber: '177' });
  const cartes = [bonus, voisine, sonde];

  it('« 177 » trouve « 177† » dans l’extension principale, avant le n° 177 d’une extension bonus', () => {
    expect(findByCollectorNumber(cartes, '177', 'tst')).toBe(sonde);
    expect(findByCollectorNumber(cartes, '0177/286', 'tst')).toBe(sonde);
    expect(findByCollectorNumber(cartes, '177†', 'tst')).toBe(sonde);
    expect(findByCollectorNumber(cartes, 'TST 177', 'tst')).toBe(sonde);
    // La carte bonus se saisit toujours avec son code.
    expect(findByCollectorNumber(cartes, 'BON 177', 'tst')).toBe(bonus);
  });

  it('la carte qui porte exactement le numéro passe avant celle au signe final', () => {
    const exacte = makeCard({ id: 'exacte', set: 'tst', collectorNumber: '177' });
    expect(findByCollectorNumber([sonde, exacte, bonus], '177', 'tst')).toBe(exacte);
    expect(findByCollectorNumber([sonde, exacte, bonus], '177†', 'tst')).toBe(sonde);
  });

  it('sans extension principale donnée, le numéro exact passe d’abord', () => {
    expect(findByCollectorNumber(cartes, '177')).toBe(bonus);
    expect(findByCollectorNumber([voisine, sonde], '177')).toBe(sonde);
  });

  it('ne retire jamais une lettre, et ne trouve pas un autre signe', () => {
    const lettre = makeCard({ id: 'lettre', set: 'tst', collectorNumber: '551a' });
    expect(findByCollectorNumber([lettre], '551', 'tst')).toBeUndefined();
    expect(findByCollectorNumber([lettre], '551A', 'tst')).toBe(lettre);
    expect(findByCollectorNumber(cartes, '177★', 'tst')).toBeUndefined();
  });
});

describe('identifiants remplacés (une française à la place de sa jumelle anglaise)', () => {
  const sonde = makeCard({
    id: 'fr-sonde',
    collectorNumber: '177†',
    lang: 'fr',
    englishId: 'en-sonde',
  });
  const ours = makeCard({ id: 'fr-ours', collectorNumber: '12', lang: 'fr', englishId: 'en-ours' });
  const seule = makeCard({ id: 'en-seule', collectorNumber: '300' });
  const remplaces = replacedCardIds([sonde, ours, seule]);

  it('dit quel identifiant chaque carte remplace', () => {
    expect([...remplaces]).toEqual([
      ['en-sonde', 'fr-sonde'],
      ['en-ours', 'fr-ours'],
    ]);
    expect(replacedCardIds([makeCard({ id: 'a', englishId: 'a' })]).size).toBe(0);
  });

  it('un lot qui tenait l’anglaise garde tous ses exemplaires, dans l’ordre de saisie', () => {
    const lot = [
      { cardId: 'en-sonde', qty: 2 },
      { cardId: 'en-seule', qty: 1 },
      { cardId: 'fr-sonde', qty: 1 },
      { cardId: 'en-ours', qty: 3 },
    ];
    const courant = withCurrentIds(lot, remplaces);

    expect(courant).toEqual([
      { cardId: 'fr-sonde', qty: 3 },
      { cardId: 'en-seule', qty: 1 },
      { cardId: 'fr-ours', qty: 3 },
    ]);
    expect(poolSize(courant)).toBe(poolSize(lot));
    const montrees = (entrees: typeof lot) =>
      resolvePool(entrees, [sonde, ours, seule]).reduce((n, c) => n + c.qty, 0);
    // Avec les cartes d'aujourd'hui, tout le lot est montré.
    expect(montrees(courant)).toBe(7);
    // Sans cela, les exemplaires tenus sous l'identifiant anglais ne sont pas montrés.
    expect(montrees(lot)).toBe(2);
  });

  it('rend la liste elle-même quand rien ne change', () => {
    const lot = [{ cardId: 'fr-sonde', qty: 1 }];
    expect(withCurrentIds(lot, remplaces)).toBe(lot);
    expect(withCurrentIds(lot, new Map())).toBe(lot);
  });
});
