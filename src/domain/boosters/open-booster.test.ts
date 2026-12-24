import { describe, expect, it } from 'vitest';
import type { Card, Rarity } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import { seededRandom } from '../recommendation/random';
import { boosterSize, type BoosterProfile } from './booster-profile';
import {
  boosterMarkedSets,
  emptyOptions,
  hasFrameEffect,
  indexCards,
  matchesBorder,
  matchesFilter,
  openBooster,
  openBoosters,
  optionCandidates,
  poolEntries,
} from './open-booster';

/** Extension fictive : 20 communes, 8 inhabituelles, 4 rares, 2 mythiques, des terrains. */
function carte(id: string, rarity: Rarity, extra: Partial<Card> = {}): Card {
  return makeCard({
    id,
    oracleId: `oracle-${id}`,
    name: id,
    collectorNumber: id,
    rarity,
    ...extra,
  });
}
const serie = (prefixe: string, n: number, rarity: Rarity, extra: Partial<Card> = {}) =>
  Array.from({ length: n }, (_, i) => carte(`${prefixe}${String(i + 1)}`, rarity, extra));

const communes = serie('c', 20, 'common');
const inhabituelles = serie('u', 8, 'uncommon');
const rares = serie('r', 4, 'rare');
const mythiques = serie('m', 2, 'mythic');
const basiques = serie('b', 5, 'common', { typeLine: 'Basic Land — Forest' });
const terrains = serie('t', 2, 'common', { typeLine: 'Land' });
const jeton = carte('jeton', 'common', { layout: 'token', typeLine: 'Token Creature — Bear' });
const horsBooster = carte('promo', 'rare', { booster: false });
const bonus = serie('bonus', 3, 'rare', { set: 'bon' });
const CARTES = [
  ...communes,
  ...inhabituelles,
  ...rares,
  ...mythiques,
  ...basiques,
  ...terrains,
  jeton,
  horsBooster,
  ...bonus,
];

/** Profil fictif, sur le modèle du Play Booster (taux inventés pour le test). */
const PROFIL: BoosterProfile = {
  set: 'tst',
  version: 1,
  source: 'https://exemple.test/profil-fictif',
  slots: [
    {
      label: 'Communes',
      count: 6,
      options: [{ weight: 1, rarity: ['common'], filter: 'nonland' }],
    },
    {
      label: 'Commune ou bonus',
      count: 1,
      options: [
        { weight: 9, rarity: ['common'], filter: 'nonland' },
        { weight: 1, set: 'bon' },
      ],
    },
    { label: 'Inhabituelles', count: 3, options: [{ weight: 1, rarity: ['uncommon'] }] },
    {
      label: 'Rare ou mythique',
      count: 1,
      options: [
        { weight: 6, rarity: ['rare'] },
        { weight: 1, rarity: ['mythic'] },
      ],
    },
    {
      label: 'Terrain',
      count: 1,
      options: [
        { weight: 4, filter: 'basic-land' },
        { weight: 1, filter: 'nonbasic-land', foil: true },
      ],
    },
    { label: 'Joker', count: 1, options: [{ weight: 1 }] },
    { label: 'Joker brillant', count: 1, options: [{ weight: 1, foil: true }] },
  ],
};

const parId = new Map(CARTES.map((c) => [c.id, c]));
const rarete = (id: string) => parId.get(id)?.rarity;

describe('ouverture d’un booster', () => {
  it('remplit chaque emplacement selon le profil', () => {
    const booster = openBooster(PROFIL, CARTES, seededRandom('graine'));
    expect(booster).toHaveLength(boosterSize(PROFIL));
    expect(boosterSize(PROFIL)).toBe(14);
    const duSlot = (label: string) => booster.filter((c) => c.slot === label);
    expect(duSlot('Communes').map((c) => rarete(c.cardId))).toEqual(Array(6).fill('common'));
    expect(duSlot('Inhabituelles').every((c) => rarete(c.cardId) === 'uncommon')).toBe(true);
    expect(['rare', 'mythic']).toContain(rarete(duSlot('Rare ou mythique')[0]?.cardId ?? ''));
    const terrain = parId.get(duSlot('Terrain')[0]?.cardId ?? '');
    expect(terrain?.typeLine).toMatch(/Land/);
    expect(duSlot('Joker brillant')[0]?.foil).toBe(true);
    expect(duSlot('Joker')[0]?.foil).toBe(false);
  });

  it('se rejoue à l’identique avec la même graine', () => {
    expect(openBoosters(PROFIL, CARTES, 'soirée', 6)).toEqual(
      openBoosters(PROFIL, CARTES, 'soirée', 6),
    );
    expect(openBoosters(PROFIL, CARTES, 'soirée', 6)).not.toEqual(
      openBoosters(PROFIL, CARTES, 'autre soirée', 6),
    );
    // Même ouverture quel que soit l'ordre des cartes (réseau ou cache de l'appareil).
    expect(openBoosters(PROFIL, [...CARTES].reverse(), 'soirée', 6)).toEqual(
      openBoosters(PROFIL, CARTES, 'soirée', 6),
    );
    // Six boosters différents dans une même ouverture.
    const [premier, deuxieme] = openBoosters(PROFIL, CARTES, 'soirée', 2);
    expect(premier).not.toEqual(deuxieme);
  });

  it('ne sort ni jeton, ni carte hors booster, ni deux fois la même carte non brillante', () => {
    for (let i = 0; i < 300; i++) {
      const booster = openBooster(PROFIL, CARTES, seededRandom(i));
      const ids = booster.map((c) => c.cardId);
      expect(ids).not.toContain('jeton');
      expect(ids).not.toContain('promo');
      const nonBrillantes = booster.filter((c) => !c.foil).map((c) => c.cardId);
      expect(new Set(nonBrillantes).size).toBe(nonBrillantes.length);
    }
  });

  it('respecte les poids : environ une mythique pour sept boosters', () => {
    const n = 3500;
    let mythiquesSorties = 0;
    let bonusSortis = 0;
    for (let i = 0; i < n; i++) {
      const booster = openBooster(PROFIL, CARTES, seededRandom(`stat-${String(i)}`));
      const rare = booster.find((c) => c.slot === 'Rare ou mythique');
      if (rarete(rare?.cardId ?? '') === 'mythic') mythiquesSorties++;
      if (booster.some((c) => c.slot === 'Commune ou bonus' && c.cardId.startsWith('bonus')))
        bonusSortis++;
    }
    expect(mythiquesSorties / n).toBeGreaterThan(1 / 7 - 0.02);
    expect(mythiquesSorties / n).toBeLessThan(1 / 7 + 0.02);
    expect(bonusSortis / n).toBeGreaterThan(0.08);
    expect(bonusSortis / n).toBeLessThan(0.12);
  });

  it('ignore une possibilité sans carte, et laisse vide un emplacement impossible', () => {
    const sansMythique = CARTES.filter((c) => c.rarity !== 'mythic' && c.set === 'tst');
    expect(emptyOptions(PROFIL, sansMythique)).toEqual([
      { slot: 'Commune ou bonus', option: { weight: 1, set: 'bon' } },
      { slot: 'Rare ou mythique', option: { weight: 1, rarity: ['mythic'] } },
    ]);
    for (let i = 0; i < 50; i++) {
      const booster = openBooster(PROFIL, sansMythique, seededRandom(i));
      expect(rarete(booster.find((c) => c.slot === 'Rare ou mythique')?.cardId ?? '')).toBe('rare');
    }
    const sansTerrain = sansMythique.filter((c) => !c.typeLine.includes('Land'));
    const booster = openBooster(PROFIL, sansTerrain, seededRandom('x'));
    expect(booster.some((c) => c.slot === 'Terrain')).toBe(false);
    expect(booster).toHaveLength(13);
  });

  it('accepte de répéter une carte quand il n’en reste pas d’autre', () => {
    const profil: BoosterProfile = {
      ...PROFIL,
      slots: [{ label: 'Rares', count: 6, options: [{ weight: 1, rarity: ['rare'] }] }],
    };
    const ids = openBooster(profil, CARTES, seededRandom('r')).map((c) => c.cardId);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(4);
  });

  it('ne sort pas deux impressions d’une même carte dans un booster', () => {
    const profil: BoosterProfile = {
      ...PROFIL,
      slots: [{ label: 'Rares', count: 2, options: [{ weight: 1, rarity: ['rare'] }] }],
    };
    const variantes = [
      carte('ours', 'rare', { oracleId: 'oracle-ours' }),
      carte('ours-sans-bordure', 'rare', { oracleId: 'oracle-ours', borderColor: 'borderless' }),
      carte('loup', 'rare', { oracleId: 'oracle-loup' }),
    ];
    for (let i = 0; i < 100; i++) {
      const ids = openBooster(profil, variantes, seededRandom(i)).map((c) => c.cardId);
      expect(ids).toContain('loup');
    }
  });

  it('limite une possibilité à une plage de numéros de collection', () => {
    const cartes = [
      carte('base', 'rare', { collectorNumber: '120' }),
      carte('variante', 'rare', { collectorNumber: '301' }),
      carte('etoile', 'rare', { collectorNumber: '12★' }),
    ];
    const option = { weight: 1, collectorNumbers: { from: 1, to: 271 } };
    expect(optionCandidates(option, 'tst', cartes).map((c) => c.id)).toEqual(['base', 'etoile']);
  });

  it('distingue les variantes par leur bordure et leur illustration', () => {
    const cartes = [
      carte('noire', 'rare', { borderColor: 'black' }),
      carte('blanche', 'rare', { borderColor: 'white' }),
      carte('ancienne', 'rare'), // gardée avant la v0.4 : ni bordure ni illustration connues
      carte('sans-bordure', 'rare', { borderColor: 'borderless', fullArt: false }),
      carte('plaine', 'common', { typeLine: 'Basic Land — Plains', fullArt: false }),
      carte('plaine-integrale', 'common', { typeLine: 'Basic Land — Plains', fullArt: true }),
      carte('plaine-ancienne', 'common', { typeLine: 'Basic Land — Plains' }),
    ];
    const ids = (option: Parameters<typeof optionCandidates>[0]) =>
      optionCandidates(option, 'tst', cartes).map((c) => c.id);
    expect(ids({ weight: 1, rarity: ['rare'], border: 'borderless' })).toEqual(['sans-bordure']);
    expect(ids({ weight: 1, rarity: ['rare'], border: 'bordered' })).toEqual([
      'ancienne',
      'blanche',
      'noire',
    ]);
    expect(ids({ weight: 1, filter: 'basic-land', fullArt: true })).toEqual(['plaine-integrale']);
    expect(ids({ weight: 1, filter: 'basic-land', fullArt: false })).toEqual([
      'plaine',
      'plaine-ancienne',
    ]);
    // Sans attribut demandé, toutes les impressions comptent.
    expect(ids({ weight: 1, rarity: ['rare'] })).toHaveLength(4);
    expect(ids({ weight: 1, border: 'borderless', fullArt: true })).toEqual([]);
  });

  it('distingue deux familles de variantes de même bordure par leur effet de cadre', () => {
    const variante = (id: string, numero: string, frameEffects?: string[]) =>
      carte(id, 'rare', {
        oracleId: 'oracle-ours',
        collectorNumber: numero,
        borderColor: 'borderless',
        frameEffects,
      });
    const cartes = [
      carte('ours', 'rare', { oracleId: 'oracle-ours', collectorNumber: '12', frameEffects: [] }),
      variante('ours-scene', '205', ['legendary', 'inverted']),
      variante('ours-tresor', '230', ['showcase']),
      variante('ours-etendu', '290', ['extendedart']),
      // Gardée avant la v0.4 : ses effets de cadre ne sont pas connus.
      variante('ours-ancien', '300'),
    ];
    const ids = (option: Parameters<typeof optionCandidates>[0]) =>
      optionCandidates(option, 'tst', cartes).map((c) => c.id);
    const sansBordure = { weight: 1, printing: 'variant', border: 'borderless' } as const;
    expect(ids({ ...sansBordure, frameEffect: 'showcase' })).toEqual(['ours-tresor']);
    expect(ids({ ...sansBordure, frameEffect: 'inverted' })).toEqual(['ours-scene']);
    expect(ids({ weight: 1, frameEffect: 'extendedart' })).toEqual(['ours-etendu']);
    // Un effet que personne ne porte : aucune carte, pas même celle aux effets inconnus.
    expect(ids({ weight: 1, frameEffect: 'etched' })).toEqual([]);
    // Sans effet demandé, toutes les variantes comptent.
    expect(ids(sansBordure)).toHaveLength(4);
    expect(hasFrameEffect({ frameEffects: undefined }, 'showcase')).toBe(false);
  });

  it('distingue l’impression principale de ses variantes, à bordure ou non', () => {
    const cartes = [
      carte('ours', 'rare', { oracleId: 'oracle-ours', collectorNumber: '12' }),
      carte('ours-hoard', 'rare', { oracleId: 'oracle-ours', collectorNumber: '230' }),
      carte('ours-scene', 'rare', {
        oracleId: 'oracle-ours',
        collectorNumber: '205',
        borderColor: 'borderless',
      }),
      // Seule impression de sa carte, sans bordure : principale.
      carte('araignee', 'rare', { collectorNumber: '99', borderColor: 'borderless' }),
      carte('loup', 'rare', { collectorNumber: '40' }),
    ];
    const ids = (option: Parameters<typeof optionCandidates>[0]) =>
      optionCandidates(option, 'tst', cartes).map((c) => c.id);
    expect(ids({ weight: 1, printing: 'main' })).toEqual(['araignee', 'loup', 'ours']);
    expect(ids({ weight: 1, printing: 'variant' })).toEqual(['ours-hoard', 'ours-scene']);
    expect(ids({ weight: 1, printing: 'variant', border: 'bordered' })).toEqual(['ours-hoard']);
    expect(ids({ weight: 1, printing: 'variant', border: 'borderless' })).toEqual(['ours-scene']);
    // Sans `printing`, toutes les impressions comptent.
    expect(ids({ weight: 1 })).toHaveLength(5);
    // Le tirage ne prend que l'impression demandée, quel que soit l'ordre des cartes.
    const profil: BoosterProfile = {
      ...PROFIL,
      slots: [
        { label: 'Base', count: 1, options: [{ weight: 1, printing: 'main' }] },
        { label: 'Variante', count: 1, options: [{ weight: 1, printing: 'variant' }] },
      ],
    };
    for (let i = 0; i < 100; i++) {
      for (const ordre of [cartes, [...cartes].reverse()]) {
        const [base, variante] = openBooster(profil, ordre, seededRandom(i));
        expect(['araignee', 'loup', 'ours']).toContain(base?.cardId);
        expect(['ours-hoard', 'ours-scene']).toContain(variante?.cardId);
      }
    }
    expect(emptyOptions(profil, cartes.slice(0, 1))).toEqual([
      { slot: 'Variante', option: { weight: 1, printing: 'variant' } },
    ]);
  });

  it('ne sort pas une carte deux fois sous son impression principale et sa variante', () => {
    const cartes = [
      carte('ours', 'rare', { oracleId: 'oracle-ours', collectorNumber: '12' }),
      carte('ours-hoard', 'rare', { oracleId: 'oracle-ours', collectorNumber: '230' }),
      carte('loup', 'rare', { oracleId: 'oracle-loup', collectorNumber: '40' }),
    ];
    const profil: BoosterProfile = {
      ...PROFIL,
      slots: [
        { label: 'Base', count: 1, options: [{ weight: 1, printing: 'main' }] },
        { label: 'Base ou variante', count: 1, options: [{ weight: 1 }] },
      ],
    };
    let oursPuisLoup = 0;
    for (let i = 0; i < 200; i++) {
      const [base, autre] = openBooster(profil, cartes, seededRandom(`doublon-${String(i)}`));
      // Après l'ours, ni l'ours ni sa variante : le loup.
      if (base?.cardId === 'ours') {
        expect(autre?.cardId).toBe('loup');
        oursPuisLoup++;
      }
      if (base?.cardId === 'loup') expect(autre?.cardId).not.toBe('loup');
    }
    expect(oursPuisLoup).toBeGreaterThan(50);
  });

  it('tire une autre possibilité quand le groupe tiré n’a plus de carte neuve', () => {
    // Un groupe d'une seule variante : après elle (ou sa version de base), il est épuisé.
    const cartes = [
      carte('ours', 'common', { oracleId: 'oracle-ours', collectorNumber: '12' }),
      carte('ours-klingon', 'common', { oracleId: 'oracle-ours', collectorNumber: '230' }),
      carte('loup', 'common', { oracleId: 'oracle-loup', collectorNumber: '40' }),
      carte('renard', 'common', { oracleId: 'oracle-renard', collectorNumber: '41' }),
    ];
    const profil: BoosterProfile = {
      ...PROFIL,
      slots: [
        { label: 'Variante', count: 1, options: [{ weight: 1, printing: 'variant' }] },
        {
          label: 'Communes',
          count: 2,
          options: [
            { weight: 9, printing: 'variant' },
            { weight: 1, printing: 'main' },
          ],
        },
      ],
    };
    for (let i = 0; i < 200; i++) {
      const booster = openBooster(profil, cartes, seededRandom(`epuise-${String(i)}`));
      const [variante, ...communes] = booster.map((c) => c.cardId);
      expect(variante).toBe('ours-klingon');
      // Ni la variante une deuxième fois, ni sa version de base : les deux autres communes.
      expect(communes.sort()).toEqual(['loup', 'renard']);
    }
  });

  it('ouvre plusieurs boosters comme autant d’ouvertures séparées', () => {
    const boosters = openBoosters(PROFIL, CARTES, 'soirée', 3);
    expect(boosters).toEqual(
      [1, 2, 3].map((i) => openBooster(PROFIL, CARTES, seededRandom(`soirée/${String(i)}`))),
    );
  });

  it('prend les cartes d’une feuille bonus dans leur extension', () => {
    const option = { weight: 1, set: 'BON' };
    expect(optionCandidates(option, 'tst', CARTES).map((c) => c.id)).toEqual([
      'bonus1',
      'bonus2',
      'bonus3',
    ]);
  });
});

describe('extension sans aucune carte marquée « dans les boosters »', () => {
  /*
   * Une extension récente vue en français : Scryfall a laissé toutes ses impressions à
   * `booster: false`. La marque ne dit alors rien, et toutes ses cartes (hors jetons) comptent.
   */
  const SANS_MARQUE = CARTES.map((c) => ({ ...c, lang: 'fr', booster: false }));

  it('reconnaît les extensions où la marque fait foi, sans compter les jetons', () => {
    expect([...boosterMarkedSets(CARTES)].sort()).toEqual(['bon', 'tst']);
    expect(boosterMarkedSets(SANS_MARQUE).size).toBe(0);
    // Un jeton marqué « booster » ne suffit pas : il ne sort jamais d'un emplacement.
    const jetonMarque = [...SANS_MARQUE, { ...jeton, id: 'jeton-marque', booster: true }];
    expect(boosterMarkedSets(jetonMarque).size).toBe(0);
    // Le code de l'extension se compare sans tenir compte de la casse.
    expect([...boosterMarkedSets([carte('x', 'common', { set: 'TST' })])]).toEqual(['tst']);
  });

  it('remplit quand même chaque emplacement, au lieu d’ouvrir des boosters vides', () => {
    expect(emptyOptions(PROFIL, SANS_MARQUE)).toEqual([]);
    for (const booster of openBoosters(PROFIL, SANS_MARQUE, 'vf', 6)) {
      expect(booster).toHaveLength(boosterSize(PROFIL));
      expect(booster.filter((c) => c.slot === 'Communes')).toHaveLength(6);
      // Les jetons restent exclus.
      expect(booster.map((c) => c.cardId)).not.toContain('jeton');
    }
  });

  it('prend alors toutes les cartes de l’extension, hors jetons, avec les filtres habituels', () => {
    const ids = (option: { weight: number; rarity?: Rarity[] }) =>
      optionCandidates(option, 'tst', SANS_MARQUE).map((c) => c.id);
    // La carte « promo » compte aussi : rien ne la distingue plus des autres rares.
    expect(ids({ weight: 1, rarity: ['rare'] })).toEqual(['promo', 'r1', 'r2', 'r3', 'r4']);
    expect(ids({ weight: 1, rarity: ['mythic'] })).toEqual(['m1', 'm2']);
    expect(ids({ weight: 1 })).not.toContain('jeton');
  });

  it('se décide extension par extension : la feuille bonus sans marque, pas l’extension', () => {
    // L'extension principale est marquée ; sa feuille bonus (« bon ») ne l'est pas du tout.
    const cartes = CARTES.map((c) => (c.set === 'bon' ? { ...c, booster: false } : c));
    expect([...boosterMarkedSets(cartes)]).toEqual(['tst']);
    expect(optionCandidates({ weight: 1, set: 'bon' }, 'tst', cartes).map((c) => c.id)).toEqual([
      'bonus1',
      'bonus2',
      'bonus3',
    ]);
    // Dans l'extension principale, la marque fait toujours foi : « promo » ne sort pas.
    expect(
      optionCandidates({ weight: 1, rarity: ['rare'] }, 'tst', cartes).map((c) => c.id),
    ).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(emptyOptions(PROFIL, cartes)).toEqual([]);
  });

  it('garde la marque dès qu’une seule carte de l’extension la porte', () => {
    // Impressions françaises sans marque, une seule carte restée en anglais et marquée :
    // la marque fait foi, seule cette carte sort (le cache se renouvelle ensuite en ligne).
    const cartes = SANS_MARQUE.map((c) =>
      c.id === 'r1' ? { ...c, lang: 'en', booster: true } : c,
    );
    expect(
      optionCandidates({ weight: 1, rarity: ['rare'] }, 'tst', cartes).map((c) => c.id),
    ).toEqual(['r1']);
    expect(optionCandidates({ weight: 1, rarity: ['common'] }, 'tst', cartes)).toEqual([]);
  });

  it('rejoue la même ouverture avec la même graine, et accepte un index déjà calculé', () => {
    expect(openBoosters(PROFIL, SANS_MARQUE, 'vf', 2)).toEqual(
      openBoosters(PROFIL, [...SANS_MARQUE].reverse(), 'vf', 2),
    );
    const index = indexCards(SANS_MARQUE);
    expect(index.markedSets.size).toBe(0);
    expect(index.printings.get('r1')).toBe('main');
    const option = { weight: 1, rarity: ['uncommon' as const] };
    expect(optionCandidates(option, 'tst', SANS_MARQUE, index)).toEqual(
      optionCandidates(option, 'tst', SANS_MARQUE),
    );
  });
});

describe('plage de numéros : le profil fait autorité sur la marque « dans les boosters »', () => {
  /*
   * Une extension où Scryfall ne marque que les cartes de base (numéros 1 à 4) : ni les variantes
   * que la source met dans les boosters (11 à 14), ni celles d'un autre produit (21 et 22), de
   * mêmes attributs. Seule une plage de numéros, relevée à la main, les sépare.
   */
  const base = Array.from({ length: 4 }, (_, i) =>
    carte(`base${String(i + 1)}`, 'rare', { collectorNumber: String(i + 1) }),
  );
  const variante = (numero: number, de: Card) =>
    carte(`variante${String(numero)}`, 'rare', {
      oracleId: de.oracleId,
      name: de.name,
      collectorNumber: String(numero),
      borderColor: 'borderless',
      booster: false,
    });
  const variantes = base.map((c, i) => variante(11 + i, c));
  const reservees = base.slice(0, 2).map((c, i) => variante(21 + i, c));
  const jetonNonMarque = carte('jeton12', 'rare', {
    collectorNumber: '12',
    layout: 'token',
    typeLine: 'Token Creature — Bear',
    booster: false,
  });
  const EXTENSION = [...base, ...variantes, ...reservees, jetonNonMarque];
  const ids = (option: BoosterProfile['slots'][number]['options'][number], cartes = EXTENSION) =>
    optionCandidates(option, 'tst', cartes).map((c) => c.id);
  const PLAGE = { from: 11, to: 14 };

  it('suit la marque pour une possibilité sans plage', () => {
    expect([...boosterMarkedSets(EXTENSION)]).toEqual(['tst']);
    expect(ids({ weight: 1, rarity: ['rare'] })).toEqual(['base1', 'base2', 'base3', 'base4']);
    // Sans plage, aucune variante non marquée ne sort, quels que soient les attributs demandés.
    expect(ids({ weight: 1, printing: 'variant', border: 'borderless' })).toEqual([]);
  });

  it('prend les cartes de la plage que Scryfall ne marque pas', () => {
    const option = { weight: 1, printing: 'variant' as const, collectorNumbers: PLAGE };
    expect(ids(option)).toEqual(['variante11', 'variante12', 'variante13', 'variante14']);
    // Les impressions d'un autre produit, hors de la plage, restent dehors ; un jeton aussi,
    // même si son numéro est dans la plage.
    expect(ids(option)).not.toContain('variante21');
    expect(ids(option)).not.toContain('jeton12');
  });

  it('garde toutes les autres conditions de la possibilité', () => {
    expect(ids({ weight: 1, rarity: ['mythic'], collectorNumbers: PLAGE })).toEqual([]);
    expect(ids({ weight: 1, border: 'bordered', collectorNumbers: PLAGE })).toEqual([]);
    expect(ids({ weight: 1, printing: 'main', collectorNumbers: PLAGE })).toEqual([]);
    expect(ids({ weight: 1, set: 'bon', collectorNumbers: PLAGE })).toEqual([]);
    expect(
      ids({ weight: 1, border: 'borderless', collectorNumbers: { from: 12, to: 13 } }),
    ).toEqual(['variante12', 'variante13']);
  });

  it('donne les mêmes cartes quelle que soit la marque', () => {
    const option = { weight: 1, printing: 'variant' as const, collectorNumbers: PLAGE };
    const toutes = EXTENSION.map((c) => ({ ...c, booster: true }));
    const aucune = EXTENSION.map((c) => ({ ...c, booster: false }));
    expect(ids(option, toutes)).toEqual(ids(option));
    expect(ids(option, aucune)).toEqual(ids(option));
    // Une plage sur des cartes marquées ne change rien non plus.
    expect(ids({ weight: 1, collectorNumbers: { from: 1, to: 4 } })).toEqual(
      ids({ weight: 1, rarity: ['rare'] }),
    );
  });

  it('compare la partie numérique en tête du numéro : un signe ou une lettre n’écarte pas une carte', () => {
    // Ce que la marque écartait, une plage ne l'écarte plus : dans la plage 11 à 14, « 12★ » et
    // « 13a » comptent pour 12 et 13, et une impression d'un autre produit qui porte un numéro
    // de la plage y entre aussi. C'est à qui écrit la plage de vérifier, sur les fiches
    // anglaises, qu'aucune impression de ce genre n'a son numéro dedans (voir le README des
    // profils). Un numéro sans chiffre en tête (« A-12 ») reste dehors.
    const [, base2, base3] = base;
    if (!base2 || !base3) throw new Error('extension fictive incomplète');
    const impression = (id: string, numero: string, de: Card) =>
      carte(id, 'rare', {
        oracleId: de.oracleId,
        name: de.name,
        collectorNumber: numero,
        borderColor: 'borderless',
        booster: false,
      });
    const cartes = [
      ...EXTENSION,
      impression('etoile', '12★', base2),
      impression('lettre', '13a', base3),
      impression('dague', '15†', base3),
      impression('autre-produit', '12', base2),
      impression('prefixe', 'A-12', base2),
    ];
    const option = { weight: 1, printing: 'variant' as const, collectorNumbers: PLAGE };
    expect(ids(option, cartes)).toEqual([
      'autre-produit',
      'etoile',
      'lettre',
      'variante11',
      'variante12',
      'variante13',
      'variante14',
    ]);
    // Sans plage, la marque les écarte toutes, comme avant.
    expect(ids({ weight: 1, printing: 'variant' }, cartes)).toEqual([]);
  });

  it('fait sortir les variantes à leur poids, jamais une impression d’un autre produit', () => {
    const profil: BoosterProfile = {
      set: 'tst',
      version: 1,
      source: 'https://exemple.test/profil-fictif',
      slots: [
        {
          label: 'Rare',
          count: 1,
          options: [
            { weight: 3, rarity: ['rare'], printing: 'main' },
            { weight: 1, rarity: ['rare'], printing: 'variant', collectorNumbers: PLAGE },
          ],
        },
      ],
    };
    expect(emptyOptions(profil, EXTENSION)).toEqual([]);
    const sorties = openBoosters(profil, EXTENSION, 'plage', 2000).flat();
    expect(sorties).toHaveLength(2000);
    const part = sorties.filter((c) => c.cardId.startsWith('variante1')).length / sorties.length;
    // Un quart des tirages, à l'échantillonnage près.
    expect(part).toBeGreaterThan(0.22);
    expect(part).toBeLessThan(0.28);
    expect(sorties.map((c) => c.cardId)).not.toContain('variante21');
    expect(sorties.map((c) => c.cardId)).not.toContain('variante22');
    expect(sorties.map((c) => c.cardId)).not.toContain('jeton12');
  });
});

describe('sortes de cartes', () => {
  it('distingue terrains de base, autres terrains et sorts', () => {
    const foret = { typeLine: 'Basic Land — Forest' };
    const neigeuse = { typeLine: 'Basic Snow Land — Island' };
    const dual = { typeLine: 'Land — Forest Island' };
    const ours = { typeLine: 'Creature — Bear' };
    expect([foret, neigeuse, dual, ours].map((c) => matchesFilter(c, 'basic-land'))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect([foret, dual, ours].map((c) => matchesFilter(c, 'nonbasic-land'))).toEqual([
      false,
      true,
      false,
    ]);
    expect([foret, dual, ours].map((c) => matchesFilter(c, 'land'))).toEqual([true, true, false]);
    expect([foret, dual, ours].map((c) => matchesFilter(c, 'nonland'))).toEqual([
      false,
      false,
      true,
    ]);
    // Recto verso : seule la face avant compte.
    const modale = { typeLine: 'Sorcery // Land' };
    const transformable = {
      typeLine: 'Legendary Artifact // Legendary Land',
      faces: [
        { name: 'A', typeLine: 'Legendary Artifact' },
        { name: 'B', typeLine: 'Legendary Land' },
      ],
    };
    const doubleTerrain = { typeLine: 'Land // Land' };
    expect(matchesFilter(modale, 'nonland')).toBe(true);
    expect(matchesFilter(modale, 'land')).toBe(false);
    expect(matchesFilter(transformable, 'nonbasic-land')).toBe(false);
    expect(matchesFilter(doubleTerrain, 'nonbasic-land')).toBe(true);
  });
});

describe('bordures', () => {
  it('ne range parmi les cartes sans bordure que celles qui le sont', () => {
    const bordures = ['borderless', 'black', 'white', 'silver', 'gold', undefined];
    expect(bordures.map((b) => matchesBorder({ borderColor: b }, 'borderless'))).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(bordures.map((b) => matchesBorder({ borderColor: b }, 'bordered'))).toEqual([
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
  });
});

describe('lot issu des boosters', () => {
  it('compte chaque carte, brillante ou non', () => {
    expect(
      poolEntries([
        [
          { cardId: 'a', foil: false, slot: 'x' },
          { cardId: 'b', foil: true, slot: 'y' },
        ],
        [
          { cardId: 'a', foil: true, slot: 'y' },
          { cardId: 'c', foil: false, slot: 'x' },
        ],
      ]),
    ).toEqual([
      { cardId: 'a', qty: 2 },
      { cardId: 'b', qty: 1 },
      { cardId: 'c', qty: 1 },
    ]);
  });
});
