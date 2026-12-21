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
/** Cartes de chaque sorte (sorts et autres terrains) qui ont aussi deux variantes. */
const AVEC_VARIANTES = 2;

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
            // Variantes, numérotées après la carte de base : cadre particulier avec bordure,
            // et sans bordure.
            if (i <= AVEC_VARIANTES && borderColor === 'black' && !sorte.nom.startsWith('base')) {
              for (const bordure of BORDURES) {
                cartes.push({
                  ...base,
                  id: `${id}-variante-${bordure}`,
                  collectorNumber: String(cartes.length + 1),
                  borderColor: bordure,
                });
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
              (option.foil === true) === sortie.foil &&
              optionCandidates(option, profil.set, cartes).includes(carte),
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

  it('donne une place aux mythiques sans bordure, principales ou variantes (Le Hobbit)', () => {
    const profil = PROFILS.get('hob');
    expect(profil).toBeDefined();
    if (profil === undefined) return;
    const cartes = cartesFictives(profil);
    // Une seule impression, sans bordure (principale) ; une variante sans bordure.
    const mythiquesSansBordure = [
      'hob-mythic-borderless-sort-1',
      'hob-mythic-black-sort-1-variante-borderless',
    ].map((id) => cartes.find((c) => c.id === id));
    expect(mythiquesSansBordure.every((c) => c?.borderColor === 'borderless')).toBe(true);
    for (const mythique of mythiquesSansBordure) {
      if (mythique === undefined) continue;
      for (const label of ['Joker', 'Rare ou mythique', 'Carte brillante']) {
        const slot = profil.slots.find((s) => s.label === label);
        const admises = slot?.options.filter((option) =>
          optionCandidates(option, profil.set, cartes).includes(mythique),
        );
        // Dans le groupe de son impression, et dans lui seul.
        expect(
          admises?.map((o) => o.printing),
          `${label} : ${mythique.id}`,
        ).toEqual([mythique.id.includes('variante') ? 'variant' : 'main']);
      }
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
   * Une extension fictive à l'image des vraies : autant de cartes de base que l'extension en
   * compte, et des variantes à cadre avec bordure (Dragon hoard, book cover, LCARS…) et sans
   * bordure (scene…) de certaines d'entre elles, numérotées après les cartes de base. Rien ne
   * les distingue des cartes de base, ni la bordure ni l'illustration : seule l'impression.
   */
  interface Variantes {
    rarity: Rarity;
    nombre: number;
    bordure: 'black' | 'borderless';
  }
  interface ExtensionFictive {
    set: string;
    base: Record<(typeof RARETES)[number], number>;
    /** Terrains rares de l'extension principale, pris parmi ses rares. */
    terrainsRares: number;
    /** Terrains rares d'une autre provenance, seule impression de leur carte (terrains choc). */
    terrainsChoc: number;
    variantes: Variantes[];
    /** Feuille bonus d'une autre extension (Stardates…) : son code et son nombre de cartes. */
    bonus?: { set: string; nombre: number };
    /** Part publiée (ou estimée) des variantes avec bordure dans l'emplacement rare. */
    partVariantes: number;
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
    // Les variantes, après toutes les cartes de base : chacune reprend une carte de base de sa
    // rareté qui n'en a pas encore.
    const suivante = new Map<Rarity, number>();
    for (const { rarity, nombre, bordure } of ext.variantes) {
      for (let n = 0; n < nombre; n++) {
        const i = (suivante.get(rarity) ?? 0) + 1;
        suivante.set(rarity, i);
        const base = cartes.find((c) => c.id === `${rarity}-${String(i)}`);
        if (base === undefined) throw new Error(`pas assez de cartes ${rarity}`);
        cartes.push({
          ...base,
          id: `${base.id}-variante-${bordure}`,
          collectorNumber: String(cartes.length + 1),
          borderColor: bordure,
        });
      }
    }
    return cartes;
  }

  const HOBBIT: ExtensionFictive = {
    set: 'hob',
    base: { common: 60, uncommon: 55, rare: 53, mythic: 15 },
    terrainsRares: 0,
    terrainsChoc: 0,
    variantes: [
      { rarity: 'common', nombre: 2, bordure: 'borderless' }, // scene
      { rarity: 'uncommon', nombre: 6, bordure: 'black' }, // Dragon hoard
      { rarity: 'uncommon', nombre: 4, bordure: 'borderless' }, // scene
      { rarity: 'rare', nombre: 15, bordure: 'black' }, // 11 Dragon hoard, 4 book cover
      { rarity: 'rare', nombre: 9, bordure: 'borderless' }, // scene
      { rarity: 'mythic', nombre: 14, bordure: 'black' }, // 8 Dragon hoard, 6 book cover
    ],
    // Dragon hoard 2,3 % (rares, publié) et le reste, estimé : 2,72 + 1,48 %.
    partVariantes: 0.042,
  };

  const STAR_TREK: ExtensionFictive = {
    set: 'trk',
    base: { common: 81, uncommon: 110, rare: 80, mythic: 25 },
    terrainsRares: 5,
    terrainsChoc: 10,
    variantes: [
      { rarity: 'common', nombre: 1, bordure: 'black' }, // Klingon
      { rarity: 'uncommon', nombre: 18, bordure: 'black' }, // LCARS, classic Enterprise, Klingon
      { rarity: 'uncommon', nombre: 10, bordure: 'borderless' }, // scene
      { rarity: 'rare', nombre: 30, bordure: 'black' }, // LCARS, classic Enterprise, Klingon
      { rarity: 'rare', nombre: 8, bordure: 'borderless' }, // scene
      { rarity: 'mythic', nombre: 14, bordure: 'black' }, // LCARS, classic Enterprise
      { rarity: 'mythic', nombre: 7, bordure: 'borderless' }, // scene
    ],
    bonus: { set: 'sds', nombre: 30 },
    // LCARS 1,8 et classic Enterprise 1,5 % (rares, publiés) et le reste, estimé : 3,4 + 0,45 %.
    partVariantes: 0.0385,
  };

  describe.each([HOBBIT, STAR_TREK])(
    'variantes à cadre avec bordure ($set, 1 500 ouvertures)',
    (ext) => {
      const profil = PROFILS.get(ext.set);
      if (profil === undefined) throw new Error(`pas de fiche ${ext.set}`);
      const cartes = extensionFictive(ext);
      const parId = new Map(cartes.map((c) => [c.id, c]));
      const variantesAvecBordure = (rarity: Rarity) =>
        ext.variantes.find((v) => v.rarity === rarity && v.bordure === 'black')?.nombre ?? 0;
      /** Rares de base qui ont une variante à cadre avec bordure (les premières). */
      const nAvecVariante = variantesAvecBordure('rare');
      /** Rares de base sans aucune variante ni terrain : les dernières sorts. */
      const nSansVariante =
        ext.base.rare -
        ext.terrainsRares -
        ext.variantes.filter((v) => v.rarity === 'rare').reduce((total, v) => total + v.nombre, 0);
      const n = 1500;
      const boosters = openBoosters(profil, cartes, ext.set, n);
      const rares = boosters
        .map((booster) =>
          parId.get(booster.find((c) => c.slot === 'Rare ou mythique')?.cardId ?? ''),
        )
        .filter((c): c is Card => c !== undefined);

      it('trouve des cartes pour chaque possibilité', () => {
        expect(emptyOptions(profil, cartes)).toEqual([]);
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

      it('sort les variantes avec bordure de l’emplacement rare à leur taux publié', () => {
        const variantes = rares.filter(
          (c) => c.id.includes('variante') && c.borderColor !== 'borderless',
        ).length;
        // Environ 4 % (1 booster sur 25), et non 1 sur 4 comme quand elles se mêlaient aux
        // cartes de base.
        expect(variantes / n).toBeGreaterThan(ext.partVariantes - 0.018);
        expect(variantes / n).toBeLessThan(ext.partVariantes + 0.018);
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
