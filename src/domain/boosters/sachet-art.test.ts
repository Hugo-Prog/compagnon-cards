import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import { bannerCards, type BannerChoice } from '../sets/banner';
import { setKeywords } from '../sets/set-keywords';
import { sachetIllustrations, type SachetArt, type SachetArtInput } from './sachet-art';

/** Une carte fictive de l'extension « tst », une illustration par carte. */
const carte = (n: number, overrides: Partial<Card> = {}): Card =>
  makeCard({
    id: `c${String(n)}`,
    oracleId: `oracle-${String(n)}`,
    set: 'tst',
    collectorNumber: String(n),
    name: `Carte ${String(n)}`,
    illustrationId: `art-${String(n)}`,
    rarity: 'common',
    ...overrides,
  });

const heros = (n: number, rarity: Card['rarity']) =>
  carte(n, { name: `Spider-Man ${String(n)}`, rarity });

const cartes: Card[] = [
  heros(1, 'mythic'),
  heros(2, 'rare'),
  heros(3, 'common'),
  carte(4, { rarity: 'mythic', typeLine: 'Legendary Creature — Human' }),
  carte(5, { rarity: 'mythic' }),
  carte(6, { rarity: 'rare' }),
  carte(7, { rarity: 'rare' }),
  carte(8),
  carte(9),
  carte(10, { typeLine: 'Basic Land — Forest', name: 'Forest' }),
];

const base: SachetArtInput = {
  cards: cartes,
  setCode: 'tst',
  seed: 'graine',
  count: 6,
  keywords: ['Spider-Man'],
};

const ids = (arts: SachetArt[]) => arts.map((a) => (a.kind === 'card' ? a.card.id : a.kind));
const triés = (arts: SachetArt[]) => [...ids(arts)].sort();

describe('illustrations des sachets', () => {
  it('sans réglage : les cartes à mot-clé d’abord, puis mythiques légendaires, mythiques, rares', () => {
    const arts = sachetIllustrations(base);
    expect(arts).toHaveLength(6);
    // Toutes différentes ; la commune à mot-clé passe avant les mythiques sans mot-clé.
    expect(triés(arts)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].sort());
    // Sans mot-clé reconnu : mythique légendaire, mythique, puis les rares.
    const sansMot = sachetIllustrations({ ...base, keywords: ['Kirk'] });
    expect(triés(sansMot)).toEqual(['c1', 'c2', 'c4', 'c5', 'c6', 'c7'].sort());
  });

  it('tire avec la graine : même graine, mêmes sachets', () => {
    const autres = cartes.map((c, i) => (i < 3 ? c : { ...c, name: `Spider-Man bis ${c.id}` }));
    const entree = { ...base, cards: autres };
    expect(sachetIllustrations(entree)).toEqual(sachetIllustrations(entree));
    const ordres = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((g) =>
        ids(sachetIllustrations({ ...entree, seed: g })).join(),
      ),
    );
    expect(ordres.size).toBeGreaterThan(1);
  });

  it('préfère les impressions principales du booster', () => {
    const variante = carte(11, {
      name: 'Spider-Man 1',
      oracleId: 'oracle-1',
      rarity: 'mythic',
      illustrationId: 'art-variante',
    });
    const horsBooster = { ...heros(12, 'mythic'), booster: false };
    const avecVariantes = [variante, horsBooster, ...cartes];
    // La mythique principale c1 passe avant sa variante et avant la carte hors booster.
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      expect(ids(sachetIllustrations({ ...base, seed, count: 1, cards: avecVariantes }))).toEqual([
        'c1',
      ]);
    }
  });

  it('recommence quand il y a moins de cartes que de sachets', () => {
    const arts = sachetIllustrations({ ...base, cards: [heros(1, 'mythic'), carte(2)] });
    expect(triés(arts)).toEqual(['c1', 'c1', 'c1', 'c2', 'c2', 'c2']);
    expect(sachetIllustrations({ ...base, cards: [] })).toEqual([]);
  });

  it('suit la carte choisie pour le bandeau', () => {
    const arts = sachetIllustrations({
      ...base,
      banner: { source: 'chosen', display: 'one', seed: 0.3, chosen: 'tst/9' },
    });
    expect(ids(arts)).toEqual(Array(6).fill('c9'));
  });

  it('met une favorite par sachet, sinon les cartes de la fiche', () => {
    const favorites = sachetIllustrations({
      ...base,
      banner: { source: 'favorites', display: 'scroll', seed: 0.3 },
      favorites: ['tst/8', 'tst/9', 'tst/7'],
    });
    expect(triés(favorites)).toEqual(['c7', 'c7', 'c8', 'c8', 'c9', 'c9']);
    const fiche = sachetIllustrations({
      ...base,
      banner: { source: 'favorites', display: 'one', seed: 0.3 },
      representatives: ['tst/8'],
    });
    expect(ids(fiche)).toEqual(Array(6).fill('c8'));
    // Une carte choisie disparue : les favorites, comme le bandeau.
    const disparue = sachetIllustrations({
      ...base,
      banner: { source: 'chosen', display: 'one', seed: 0.3, chosen: 'tst/99' },
      favorites: ['tst/8'],
    });
    expect(ids(disparue)).toEqual(Array(6).fill('c8'));
  });

  it('sans favorite ni fiche, passe au choix automatique', () => {
    const arts = sachetIllustrations({
      ...base,
      banner: { source: 'favorites', display: 'one', seed: 0.3 },
    });
    expect(triés(arts)).toEqual(triés(sachetIllustrations(base)));
  });

  it('montre la carte du bandeau quand il n’en montre qu’une, le choix automatique s’il défile', () => {
    const unique = sachetIllustrations({
      ...base,
      banner: { source: 'lands', display: 'one', seed: 0.3 },
    });
    expect(ids(unique)).toEqual(Array(6).fill('c10'));
    const defile = sachetIllustrations({
      ...base,
      banner: { source: 'all', display: 'scroll', seed: 0.3 },
    });
    expect(triés(defile)).toEqual(triés(sachetIllustrations(base)));
  });

  it('montre l’image de la personne, si elle en a importé une', () => {
    const image = sachetIllustrations({
      ...base,
      banner: { source: 'image', display: 'one', seed: 0.3 },
      hasOwnImage: true,
    });
    expect(ids(image)).toEqual(Array(6).fill('image'));
    const sansImage = sachetIllustrations({
      ...base,
      banner: { source: 'image', display: 'one', seed: 0.3 },
    });
    expect(triés(sansImage)).toEqual(triés(sachetIllustrations(base)));
  });

  describe('avec les feuilles bonus d’un scellé', () => {
    /** Une carte fictive : de l'extension « spm », sauf mention contraire. */
    const fictive = (n: number, name: string, extra: Partial<Card> = {}): Card =>
      makeCard({
        id: `spm-${String(n)}`,
        oracleId: `oracle-spm-${String(n)}`,
        set: 'spm',
        collectorNumber: String(n),
        name,
        illustrationId: `art-spm-${String(n)}`,
        rarity: 'mythic',
        typeLine: 'Creature — Human',
        ...extra,
      });
    const legendaire = { typeLine: 'Legendary Creature — Human Hero' };
    // Kraven ne revient qu'une fois dans « spm » ; la feuille bonus « mar » lui en donne une
    // deuxième. Aucune carte de « spm » n'est un terrain : « Terrains » passe aux marquantes.
    const extension: Card[] = [
      fictive(1, 'Kraven, Hunter', legendaire),
      fictive(2, 'Spider-Man, Hero', legendaire),
      fictive(3, 'Spectacular Spider-Man'),
      fictive(4, 'Web'),
      fictive(5, 'Goblin'),
      fictive(6, 'Vulture'),
    ];
    const bonus = fictive(7, "Kraven's Last Hunt", {
      id: 'mar-7',
      set: 'mar',
      illustrationId: 'art-mar-7',
    });
    const nom = "Marvel's Spider-Man";

    it('ignore les cartes bonus dans les noms qui reviennent', () => {
      expect(setKeywords(undefined, nom, extension, 'spm')).toEqual(['Spider-Man']);
      expect(setKeywords(undefined, nom, [...extension, bonus], 'spm')).toEqual(['Spider-Man']);
    });

    it('tire la carte du bandeau, avant comme après le chargement des cartes bonus', () => {
      const sources: BannerChoice['source'][] = ['emblematic', 'lands', 'all'];
      for (const source of sources) {
        for (let i = 0; i < 200; i++) {
          const choix: BannerChoice = { source, display: 'one', seed: i / 200 };
          // Le bandeau ne reçoit que les cartes de l'extension.
          const duBandeau = bannerCards(extension, 'spm', choix, {
            keywords: setKeywords(undefined, nom, extension, 'spm'),
          }).cards[0];
          expect(duBandeau).toBeDefined();
          // Le scellé reçoit l'extension, puis ses feuilles bonus une fois chargées.
          for (const cards of [extension, [...extension, bonus]]) {
            const arts = sachetIllustrations({
              cards,
              setCode: 'spm',
              seed: `graine-${String(i)}`,
              count: 6,
              banner: choix,
              keywords: setKeywords(undefined, nom, cards, 'spm'),
            });
            expect(ids(arts)).toEqual(Array(6).fill(duBandeau?.id));
          }
        }
      }
    });
  });
});
