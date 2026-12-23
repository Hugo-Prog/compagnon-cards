import { describe, expect, it } from 'vitest';
import type { Card, Rarity } from '../../domain/cards/card';
import { boosterSize, type BoosterProfile } from '../../domain/boosters/booster-profile';
import {
  emptyOptions,
  openBooster,
  openBoosters,
  optionCandidates,
} from '../../domain/boosters/open-booster';
import { seededRandom } from '../../domain/recommendation/random';
import { makeCard } from '../../test/fixtures';
import { bundledBoosterProfiles } from './booster-profiles';

/*
 * Les vraies fiches de booster-profiles/, ouvertes avec des cartes fictives écrites à la main
 * (aucune donnée Scryfall) : de chaque extension citée, chaque rareté, chaque bordure, chaque
 * sorte de carte, avec ou sans illustration intégrale, impressions principales et variantes.
 */

const PROFILS = bundledBoosterProfiles();

const RARETES = ['common', 'uncommon', 'rare', 'mythic'] as const satisfies readonly Rarity[];
const BORDURES = ['black', 'borderless'];
const SORTES = [
  { nom: 'sort', typeLine: 'Creature — Bear', fullArt: false },
  { nom: 'terrain', typeLine: 'Land — Forest Island', fullArt: false },
  { nom: 'base', typeLine: 'Basic Land — Forest', fullArt: false },
  { nom: 'base-integrale', typeLine: 'Basic Land — Forest', fullArt: true },
];
/** Cartes de chaque sorte : plus que de communes dans un booster. */
const PAR_SORTE = 8;
/** Cartes de chaque sorte (sorts et autres terrains) qui ont aussi des variantes. */
const AVEC_VARIANTES = 2;
/** Effets de cadre des variantes : aucun, cadre propre à l'extension, cadre « scene ». */
const EFFETS = [undefined, 'showcase', 'inverted'];

/** Extension fictive complète pour un profil : ses cartes et celles des extensions citées. */
function cartesFictives(profil: BoosterProfile): Card[] {
  const extensions = new Set([
    profil.set,
    ...profil.slots.flatMap((s) => s.options.map((o) => o.set ?? profil.set)),
  ]);
  const cartes: Card[] = [];
  for (const set of extensions) {
    for (const rarity of RARETES) {
      for (const borderColor of BORDURES) {
        for (const sorte of SORTES) {
          for (let i = 1; i <= PAR_SORTE; i++) {
            const id = `${set}-${rarity}-${borderColor}-${sorte.nom}-${String(i)}`;
            const base = makeCard({
              id,
              oracleId: `oracle-${id}`,
              name: id,
              set,
              collectorNumber: String(cartes.length + 1),
              rarity,
              borderColor,
              fullArt: sorte.fullArt,
              typeLine: sorte.typeLine,
            });
            cartes.push(base);
            // Variantes, numérotées après la carte de base : avec et sans bordure, sans effet
            // de cadre et avec chacun des effets.
            if (i <= AVEC_VARIANTES && borderColor === 'black' && !sorte.nom.startsWith('base')) {
              for (const bordure of BORDURES) {
                for (const effet of EFFETS) {
                  cartes.push({
                    ...base,
                    id: `${id}-variante-${bordure}${effet === undefined ? '' : `-${effet}`}`,
                    collectorNumber: String(cartes.length + 1),
                    borderColor: bordure,
                    frameEffects: effet === undefined ? [] : [effet],
                  });
                }
              }
            }
          }
        }
      }
    }
    // Jamais dans un booster : un jeton et une carte que Scryfall ne marque pas « booster ».
    cartes.push(
      makeCard({ id: `${set}-jeton`, set, layout: 'token', typeLine: 'Token Creature — Bear' }),
      makeCard({ id: `${set}-promo`, set, rarity: 'rare', booster: false }),
    );
  }
  return cartes;
}

describe('fiches de boosters livrées avec l’appli', () => {
  it('couvre les extensions sourcées', () => {
    expect([...PROFILS.keys()].sort()).toEqual(['hob', 'spm', 'trk']);
  });

  describe.each([...PROFILS.values()])('$set', (profil) => {
    const cartes = cartesFictives(profil);
    const parId = new Map(cartes.map((c) => [c.id, c]));

    it('donne 14 cartes, des poids positifs, une source et des notes', () => {
      expect(boosterSize(profil)).toBe(14);
      for (const slot of profil.slots) {
        for (const option of slot.options) expect(option.weight).toBeGreaterThan(0);
      }
      expect(new URL(profil.source).hostname).toBe('magic.wizards.com');
      expect(profil.notes?.length).toBeGreaterThan(0);
    });

    it('ne demande que des cartes qui peuvent exister', () => {
      expect(emptyOptions(profil, cartes)).toEqual([]);
    });

    it('ouvre des boosters qui respectent les filtres de chaque emplacement', () => {
      // Les cartes admises par chaque possibilité, calculées une seule fois.
      const admises = new Map(
        profil.slots.flatMap((slot) =>
          slot.options.map(
            (option) => [option, new Set(optionCandidates(option, profil.set, cartes))] as const,
          ),
        ),
      );
      for (let i = 0; i < 150; i++) {
        const booster = openBooster(profil, cartes, seededRandom(`${profil.set}-${String(i)}`));
        expect(booster).toHaveLength(14);
        for (const sortie of booster) {
          const slot = profil.slots.find((s) => s.label === sortie.slot);
          const carte = parId.get(sortie.cardId);
          expect(carte).toBeDefined();
          if (slot === undefined || carte === undefined) continue;
          // La carte remplit toutes les conditions d'au moins une possibilité de son emplacement.
          const possible = slot.options.some(
            (option) =>
              (option.foil === true) === sortie.foil && admises.get(option)?.has(carte) === true,
          );
          expect(possible, `${sortie.slot} : ${carte.id}`).toBe(true);
          expect(carte.booster).toBe(true);
          expect(carte.layout).not.toBe('token');
        }
        // Une rare ou mythique, une carte brillante, un terrain.
        const rare = booster.find((c) => c.slot === 'Rare ou mythique');
        expect(['rare', 'mythic']).toContain(parId.get(rare?.cardId ?? '')?.rarity);
        expect(booster.find((c) => c.slot === 'Carte brillante')?.foil).toBe(true);
        const terrain = parId.get(booster.find((c) => c.slot === 'Terrain')?.cardId ?? '');
        expect(terrain?.typeLine).toMatch(/\bLand\b/);
      }
    });

    it('ouvre des boosters pleins même si aucune carte n’est marquée « dans les boosters »', () => {
      // Extension récente vue en français : Scryfall laisse toutes ses impressions (et celles
      // de sa feuille bonus) à `booster: false`. Les boosters ne s'ouvrent pas vides pour autant.
      const sansMarque = cartes.map((c) => ({ ...c, lang: 'fr', booster: false }));
      expect(emptyOptions(profil, sansMarque)).toEqual([]);
      for (const booster of openBoosters(profil, sansMarque, `${profil.set}-vf`, 6)) {
        expect(booster).toHaveLength(14);
        for (const sortie of booster) expect(parId.get(sortie.cardId)?.layout).not.toBe('token');
      }
    });
  });

  it('sépare les terrains rares des sorts rares (Star Trek)', () => {
    const profil = PROFILS.get('trk');
    expect(profil).toBeDefined();
    if (profil === undefined) return;
    const cartes = cartesFictives(profil);
    const parId = new Map(cartes.map((c) => [c.id, c]));
    let terrainsRares = 0;
    const n = 1500;
    // Les emplacements sont préparés une seule fois pour les 1 500 ouvertures (plus rapide).
    for (const booster of openBoosters(profil, cartes, 'terrains-rares', n)) {
      const rare = parId.get(booster.find((c) => c.slot === 'Rare ou mythique')?.cardId ?? '');
      if (
        rare?.rarity === 'rare' &&
        !rare.id.includes('variante') &&
        rare.typeLine.includes('Land')
      )
        terrainsRares++;
    }
    // Terrains choc et terrains rares de l'extension (impressions principales) : 6,4 % de
    // l'emplacement rare, pas plus.
    expect(terrainsRares / n).toBeGreaterThan(0.035);
    expect(terrainsRares / n).toBeLessThan(0.095);
  });

  it('range chaque mythique sans bordure dans un seul groupe, d’après son cadre (Le Hobbit)', () => {
    const profil = PROFILS.get('hob');
    expect(profil).toBeDefined();
    if (profil === undefined) return;
    const cartes = cartesFictives(profil);
    const groupes = (id: string, label: string) => {
      const carte = cartes.find((c) => c.id === id);
      expect(carte, id).toBeDefined();
      const slot = profil.slots.find((s) => s.label === label);
      return (slot?.options ?? [])
        .filter(
          (option) =>
            carte !== undefined && optionCandidates(option, profil.set, cartes).includes(carte),
        )
        .map((o) => [o.printing, o.frameEffect]);
    };
    for (const label of ['Joker', 'Rare ou mythique', 'Carte brillante']) {
      // Une seule impression, sans bordure : c'est la carte de base.
      expect(groupes('hob-mythic-borderless-sort-1', label)).toEqual([['main', undefined]]);
      // Cadre « Dragon hoard » et cadre « book cover », sans bordure l'un et l'autre : chacun
      // dans son groupe, et dans lui seul.
      expect(groupes('hob-mythic-black-sort-1-variante-borderless-showcase', label)).toEqual([
        ['variant', 'showcase'],
      ]);
      expect(groupes('hob-mythic-black-sort-1-variante-borderless-inverted', label)).toEqual([
        ['variant', 'inverted'],
      ]);
      // Une variante sans aucun de ces cadres (illustration étendue, promo…) ne sort pas.
      expect(groupes('hob-mythic-black-sort-1-variante-black', label)).toEqual([]);
      expect(groupes('hob-mythic-black-sort-1-variante-borderless', label)).toEqual([]);
    }
  });

  it('respecte les attributs des variantes (Spider-Man)', () => {
    const profil = PROFILS.get('spm');
    expect(profil).toBeDefined();
    if (profil === undefined) return;
    const cartes = cartesFictives(profil);
    const parId = new Map(cartes.map((c) => [c.id, c]));
    let sourceMaterial = 0;
    let spiderweb = 0;
    let bicolores = 0;
    const n = 600;
    for (let i = 0; i < n; i++) {
      const booster = openBooster(profil, cartes, seededRandom(`attributs-${String(i)}`));
      for (const sortie of booster) {
        const carte = parId.get(sortie.cardId);
        if (carte === undefined) continue;
        // Les communes de base sont des impressions principales et pas des terrains.
        if (sortie.slot === 'Communes') {
          expect(carte.id).not.toMatch(/variante/);
          expect(carte.typeLine).not.toMatch(/Land/);
        }
        // La feuille bonus vient de MAR, sans bordure.
        if (carte.set === 'mar') {
          expect(sortie.slot).toBe('Commune ou source material');
          expect(carte.borderColor).toBe('borderless');
          sourceMaterial++;
        }
        // Terrain : bicolore commun 50 %, de base « spiderweb » (illustration intégrale) 25 %.
        if (sortie.slot === 'Terrain') {
          if (carte.typeLine.startsWith('Basic') && carte.fullArt === true) spiderweb++;
          if (!carte.typeLine.startsWith('Basic')) {
            expect(carte.rarity).toBe('common');
            bicolores++;
          }
        }
      }
    }
    // Environ 1 booster sur 24.
    expect(sourceMaterial / n).toBeGreaterThan(1 / 24 - 0.025);
    expect(sourceMaterial / n).toBeLessThan(1 / 24 + 0.025);
    expect(spiderweb / n).toBeGreaterThan(0.2);
    expect(spiderweb / n).toBeLessThan(0.3);
    expect(bicolores / n).toBeGreaterThan(0.44);
    expect(bicolores / n).toBeLessThan(0.56);
  });

  /*
   * Une extension fictive de la forme des vraies : autant de cartes de base que l'extension en
   * compte, puis ses familles de variantes, numérotées après les cartes de base, avec la
   * bordure et les effets de cadre que disent les fiches anglaises de Scryfall (relevés le
   * 23 décembre 2026 ; seuls des nombres et des noms d'attributs sont repris ici, aucune
   * carte). Les familles réservées aux Collector Boosters en font partie : Scryfall ne marque
   * aucune carte de The Hobbit ni de Star Trek « dans les boosters », rien ne les écarte donc
   * d'office.
   */
  interface Famille {
    nom: string;
    /** Nombre de cartes par rareté. */
    cartes: Partial<Record<Rarity, number>>;
    bordure: 'black' | 'borderless';
    effets?: string[];
    integrale?: boolean;
    /** Mêmes cartes qu'une autre famille (ses doubles brillants des Collector Boosters). */
    doubleDe?: string;
    /** Réservée aux Collector Boosters, ou promo : la source ne la met pas dans un Play Booster. */
    reservee?: boolean;
  }
  interface ExtensionFictive {
    set: string;
    base: Record<(typeof RARETES)[number], number>;
    /** Terrains rares de l'extension principale, pris parmi ses rares. */
    terrainsRares: number;
    /** Terrains rares d'une autre provenance, seule impression de leur carte (terrains choc). */
    terrainsChoc: number;
    familles: Famille[];
    /** Feuille bonus d'une autre extension (Stardates…) : son code et son nombre de cartes. */
    bonus?: { set: string; nombre: number };
    /**
     * Vrai si Scryfall marque « dans les boosters » les cartes de base de l'extension, et elles
     * seules : aucune variante.
     */
    baseSeuleMarquee?: boolean;
    /** Les variantes au cadre propre à l'extension (Dragon hoard, LCARS…). */
    cadrePropre: (carte: Card) => boolean;
    /** Leur part publiée (ou estimée) dans l'emplacement rare. */
    partCadrePropre: number;
  }

  function extensionFictive(ext: ExtensionFictive): Card[] {
    const cartes: Card[] = [];
    const ajoute = (id: string, extra: Partial<Card>) =>
      cartes.push(
        makeCard({
          id,
          oracleId: `oracle-${id}`,
          name: id,
          set: ext.set,
          collectorNumber: String(cartes.length + 1),
          borderColor: 'black',
          frameEffects: [],
          fullArt: false,
          ...extra,
        }),
      );
    for (const rarity of RARETES) {
      for (let i = 1; i <= ext.base[rarity]; i++) {
        const terrain = rarity === 'rare' && i > ext.base.rare - ext.terrainsRares;
        ajoute(`${rarity}-${String(i)}`, { rarity, typeLine: terrain ? 'Land' : 'Creature' });
      }
    }
    for (let i = 1; i <= ext.terrainsChoc; i++) {
      ajoute(`choc-${String(i)}`, { rarity: 'rare', typeLine: 'Land — Forest Island' });
    }
    for (let i = 1; i <= 5; i++) {
      ajoute(`bicolore-${String(i)}`, { typeLine: 'Land — Forest Island' });
      ajoute(`base-${String(i)}`, { typeLine: 'Basic Land — Forest' });
      ajoute(`base-integrale-${String(i)}`, { typeLine: 'Basic Land — Forest', fullArt: true });
    }
    if (ext.bonus !== undefined) {
      const { set, nombre } = ext.bonus;
      for (let i = 1; i <= nombre; i++) {
        ajoute(`${set}-${String(i)}`, { set, rarity: 'mythic', borderColor: 'borderless' });
      }
    }
    // Les variantes, après toutes les cartes de base : chaque famille reprend, rareté par
    // rareté, les cartes de base suivantes (ou celles de la famille dont elle est le double).
    // Quand il n'en reste plus, elle reprend les premières : une carte a alors deux variantes.
    const suivante = new Map<Rarity, number>();
    const debuts = new Map<string, number>();
    for (const famille of ext.familles) {
      for (const rarity of RARETES) {
        const nombre = famille.cartes[rarity] ?? 0;
        const debut =
          famille.doubleDe === undefined
            ? (suivante.get(rarity) ?? 0)
            : (debuts.get(`${famille.doubleDe}/${rarity}`) ?? 0);
        debuts.set(`${famille.nom}/${rarity}`, debut);
        if (famille.doubleDe === undefined) suivante.set(rarity, debut + nombre);
        for (let n = 0; n < nombre; n++) {
          const i = ((debut + n) % ext.base[rarity]) + 1;
          const base = cartes.find((c) => c.id === `${rarity}-${String(i)}`);
          if (base === undefined) throw new Error(`pas de carte ${rarity} n° ${String(i)}`);
          cartes.push({
            ...base,
            id: `${base.id}-variante-${famille.nom}`,
            collectorNumber: String(cartes.length + 1),
            borderColor: famille.bordure,
            frameEffects: famille.effets ?? [],
            fullArt: famille.integrale ?? false,
            booster: ext.baseSeuleMarquee === true ? false : base.booster,
          });
        }
      }
    }
    return cartes;
  }

  const HOBBIT: ExtensionFictive = {
    set: 'hob',
    base: { common: 60, uncommon: 55, rare: 53, mythic: 15 },
    terrainsRares: 0,
    terrainsChoc: 0,
    familles: [
      // Les trois familles des Play Boosters, toutes sans bordure sur les fiches anglaises.
      {
        nom: 'tresor', // Dragon hoard
        cartes: { uncommon: 6, rare: 11, mythic: 8 },
        bordure: 'borderless',
        effets: ['showcase'],
      },
      {
        nom: 'scene',
        cartes: { common: 2, uncommon: 4, rare: 9 },
        bordure: 'borderless',
        effets: ['inverted'],
      },
      {
        nom: 'couverture', // book cover
        cartes: { rare: 4, mythic: 6 },
        bordure: 'borderless',
        effets: ['inverted'],
      },
      // Réservées aux Collector Boosters : les doubles brillants des cadres Dragon hoard et
      // book cover (rien ne les distingue de leur carte), l'illustration étendue, la mythique
      // dorée à illustration intégrale ; et la promo de Bundle.
      {
        nom: 'tresor-brillant',
        cartes: { uncommon: 6, rare: 11, mythic: 8 },
        bordure: 'borderless',
        effets: ['showcase'],
        doubleDe: 'tresor',
        reservee: true,
      },
      {
        nom: 'couverture-brillante',
        cartes: { rare: 4, mythic: 6 },
        bordure: 'borderless',
        effets: ['inverted'],
        doubleDe: 'couverture',
        reservee: true,
      },
      {
        nom: 'etendue',
        cartes: { rare: 26, mythic: 2 },
        bordure: 'black',
        effets: ['extendedart'],
        reservee: true,
      },
      { nom: 'doree', cartes: { mythic: 1 }, bordure: 'black', integrale: true, reservee: true },
      { nom: 'promo', cartes: { rare: 1 }, bordure: 'black', reservee: true },
    ],
    cadrePropre: (carte) => carte.frameEffects?.includes('showcase') === true,
    // Dragon hoard : 2,3 % (rares, publié) et 0,84 % (mythiques, estimé).
    partCadrePropre: 0.0314,
  };

  const STAR_TREK: ExtensionFictive = {
    set: 'trk',
    base: { common: 81, uncommon: 110, rare: 80, mythic: 25 },
    terrainsRares: 5,
    terrainsChoc: 10,
    familles: [
      {
        nom: 'cadre', // LCARS, classic Enterprise, Klingon : avec bordure
        cartes: { common: 1, uncommon: 18, rare: 30, mythic: 14 },
        bordure: 'black',
        effets: ['showcase'],
      },
      {
        nom: 'scene',
        cartes: { uncommon: 10, rare: 8, mythic: 7 },
        bordure: 'borderless',
        effets: ['inverted'],
      },
    ],
    bonus: { set: 'sds', nombre: 30 },
    cadrePropre: (carte) => carte.id.includes('variante') && carte.borderColor !== 'borderless',
    // LCARS 1,8 et classic Enterprise 1,5 % (rares, publiés) et le reste, estimé : 3,4 + 0,45 %.
    partCadrePropre: 0.0385,
  };

  /*
   * Spider-Man : Scryfall y marque « dans les boosters » les cartes de base et les terrains, et
   * aucune variante, pas même celles que la source met dans les Play Boosters. La feuille bonus
   * (MAR) est supposée marquée et sans bordure, comme le dit la fiche : ses fiches n'ont pas été
   * relues.
   */
  const SPIDER_MAN: ExtensionFictive = {
    set: 'spm',
    base: { common: 59, uncommon: 55, rare: 53, mythic: 15 },
    terrainsRares: 0,
    terrainsChoc: 0,
    familles: [
      {
        nom: 'sans-bordure', // web-slinger, panel, scene… et celles des Collector Boosters
        cartes: { uncommon: 3, rare: 28, mythic: 14 },
        bordure: 'borderless',
        effets: ['inverted'],
      },
      {
        nom: 'etendue',
        cartes: { rare: 34, mythic: 7 },
        bordure: 'black',
        effets: ['extendedart'],
        reservee: true,
      },
    ],
    bonus: { set: 'mar', nombre: 40 },
    baseSeuleMarquee: true,
    cadrePropre: (carte) => carte.borderColor === 'borderless',
    partCadrePropre: 0,
  };

  /**
   * Possibilités qu'on sait sans carte sur les vraies fiches, en attendant une décision (voir
   * `docs/versions/v0.5.0.md`) : emplacement et poids. Toute autre possibilité vide est une
   * faute du profil.
   */
  const VIDES_CONNUES: Record<string, string[]> = {
    // Les variantes sans bordure de Spider-Man ne sont pas marquées « dans les boosters ».
    spm: [
      'Peu communes 3',
      'Joker 1.3',
      'Rare ou mythique 4.3',
      'Rare ou mythique 0.3',
      'Carte brillante 1.2',
    ],
  };

  describe.each([HOBBIT, STAR_TREK, SPIDER_MAN])('extension de forme réelle ($set)', (ext) => {
    const profil = PROFILS.get(ext.set);
    if (profil === undefined) throw new Error(`pas de fiche ${ext.set}`);
    const cartes = extensionFictive(ext);

    it('a une forme réelle pour chaque fiche livrée', () => {
      expect([HOBBIT, STAR_TREK, SPIDER_MAN].map((e) => e.set).sort()).toEqual(
        [...PROFILS.keys()].sort(),
      );
    });

    it('trouve des cartes pour chaque possibilité de la fiche', () => {
      // Une possibilité sans carte ne sort jamais : son poids, publié par la source, est
      // perdu au profit des autres. C'est ce qui arrive quand la fiche suppose une bordure
      // ou un cadre que les fiches de Scryfall ne disent pas.
      const vides = emptyOptions(profil, cartes).map(
        ({ slot, option }) => `${slot} ${String(option.weight)}`,
      );
      expect(vides).toEqual(VIDES_CONNUES[ext.set] ?? []);
    });

    it('ne sort aucune variante que la fiche écarte', () => {
      const parId = new Map(cartes.map((c) => [c.id, c]));
      const ecartees = ext.familles
        .filter((f) => f.reservee === true && f.doubleDe === undefined)
        .map((f) => `-variante-${f.nom}`);
      const sorties = openBoosters(profil, cartes, `${ext.set}-ecartees`, 300).flat();
      expect(sorties).toHaveLength(300 * 14);
      for (const sortie of sorties) {
        const carte = parId.get(sortie.cardId);
        expect(carte, sortie.cardId).toBeDefined();
        if (ext.set === 'trk') continue; // sa fiche n'écarte rien : voir la doc
        expect(
          ecartees.some((suffixe) => sortie.cardId.endsWith(suffixe)),
          sortie.cardId,
        ).toBe(false);
      }
    });
  });

  describe.each([HOBBIT, STAR_TREK])(
    'variantes au cadre propre à l’extension ($set, 1 500 ouvertures)',
    (ext) => {
      const profil = PROFILS.get(ext.set);
      if (profil === undefined) throw new Error(`pas de fiche ${ext.set}`);
      const cartes = extensionFictive(ext);
      const parId = new Map(cartes.map((c) => [c.id, c]));
      /** Rares de base qui ont une variante au cadre propre à l'extension (les premières). */
      const nAvecVariante = ext.familles[0]?.cartes.rare ?? 0;
      /** Rares de base, hors terrains, dont aucune variante ne sort d'un Play Booster. */
      const nSansVariante =
        ext.base.rare -
        ext.terrainsRares -
        ext.familles
          .filter((f) => f.reservee !== true)
          .reduce((total, f) => total + (f.cartes.rare ?? 0), 0);
      const n = 1500;
      const boosters = openBoosters(profil, cartes, ext.set, n);
      const rares = boosters
        .map((booster) =>
          parId.get(booster.find((c) => c.slot === 'Rare ou mythique')?.cardId ?? ''),
        )
        .filter((c): c is Card => c !== undefined);

      it('trouve une rare ou mythique à chaque ouverture', () => {
        expect(rares).toHaveLength(n);
      });

      it('ne sort pas deux fois la même carte non brillante, même sous deux impressions', () => {
        // Les petits groupes (une seule commune à cadre Klingon, deux communes scene) ne
        // redonnent pas une carte déjà sortie : une autre possibilité est tirée à leur place.
        for (const booster of boosters) {
          const cartesNonBrillantes = booster
            .filter((c) => !c.foil)
            .map((c) => parId.get(c.cardId)?.oracleId ?? c.cardId);
          expect(new Set(cartesNonBrillantes).size).toBe(cartesNonBrillantes.length);
        }
      });

      it('sort les variantes au cadre propre de l’emplacement rare à leur taux publié', () => {
        const variantes = rares.filter(ext.cadrePropre).length;
        // Entre 3 et 4 % (1 booster sur 25 à 30), et non 1 sur 4 comme quand elles se mêlaient
        // aux cartes de base.
        expect(variantes / n).toBeGreaterThan(ext.partCadrePropre - 0.018);
        expect(variantes / n).toBeLessThan(ext.partCadrePropre + 0.018);
      });

      it('ne sort pas une rare qui a une variante deux fois plus souvent que les autres', () => {
        let avecVariante = 0; // carte de base ou sa variante
        let baseAvecVariante = 0; // carte de base seule
        let sansVariante = 0;
        for (const carte of rares) {
          if (carte.rarity !== 'rare' || !carte.id.startsWith('rare-')) continue;
          const numero = Number.parseInt(carte.id.slice('rare-'.length), 10);
          if (numero <= nAvecVariante) {
            avecVariante++;
            if (!carte.id.includes('variante')) baseAvecVariante++;
          } else if (numero > ext.base.rare - ext.terrainsRares - nSansVariante) {
            if (numero <= ext.base.rare - ext.terrainsRares) sansVariante++;
          }
        }
        const parCarte = (sorties: number, cartesDuGroupe: number) => sorties / cartesDuGroupe;
        const rapport =
          parCarte(avecVariante, nAvecVariante) / parCarte(sansVariante, nSansVariante);
        const rapportBase =
          parCarte(baseAvecVariante, nAvecVariante) / parCarte(sansVariante, nSansVariante);
        // La source lui donne environ 10 % de plus (sa variante), pas le double.
        expect(rapport).toBeGreaterThan(0.85);
        expect(rapport).toBeLessThan(1.4);
        // Sa version de base sort comme toute autre rare de base.
        expect(rapportBase).toBeGreaterThan(0.75);
        expect(rapportBase).toBeLessThan(1.25);
      });
    },
  );
});
