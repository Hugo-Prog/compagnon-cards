import { describe, expect, it } from 'vitest';
import type { Card, Rarity } from '../../domain/cards/card';
import { boosterSize, type BoosterProfile } from '../../domain/boosters/booster-profile';
import { emptyOptions, openBooster, optionCandidates } from '../../domain/boosters/open-booster';
import { seededRandom } from '../../domain/recommendation/random';
import { makeCard } from '../../test/fixtures';
import { bundledBoosterProfiles } from './booster-profiles';

/*
 * Les vraies fiches de booster-profiles/, ouvertes avec des cartes fictives écrites à la main
 * (aucune donnée Scryfall) : de chaque extension citée, chaque rareté, chaque bordure, chaque
 * sorte de carte, avec ou sans illustration intégrale.
 */

const PROFILS = bundledBoosterProfiles();

const RARETES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic'];
const BORDURES = ['black', 'borderless'];
const SORTES = [
  { nom: 'sort', typeLine: 'Creature — Bear', fullArt: false },
  { nom: 'terrain', typeLine: 'Land — Forest Island', fullArt: false },
  { nom: 'base', typeLine: 'Basic Land — Forest', fullArt: false },
  { nom: 'base-integrale', typeLine: 'Basic Land — Forest', fullArt: true },
];
/** Cartes de chaque sorte : plus que de communes dans un booster. */
const PAR_SORTE = 8;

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
            cartes.push(
              makeCard({
                id,
                oracleId: `oracle-${id}`,
                name: id,
                set,
                collectorNumber: String(cartes.length + 1),
                rarity,
                borderColor,
                fullArt: sorte.fullArt,
                typeLine: sorte.typeLine,
              }),
            );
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
  });

  it('sépare les terrains rares des sorts rares (Star Trek)', () => {
    const profil = PROFILS.get('trk');
    expect(profil).toBeDefined();
    if (profil === undefined) return;
    const cartes = cartesFictives(profil);
    const parId = new Map(cartes.map((c) => [c.id, c]));
    let terrainsRares = 0;
    const n = 1500;
    for (let i = 0; i < n; i++) {
      const booster = openBooster(profil, cartes, seededRandom(`terrains-rares-${String(i)}`));
      const rare = parId.get(booster.find((c) => c.slot === 'Rare ou mythique')?.cardId ?? '');
      if (
        rare?.rarity === 'rare' &&
        rare.borderColor !== 'borderless' &&
        rare.typeLine.includes('Land')
      )
        terrainsRares++;
    }
    // Terrains choc et terrains rares de l'extension : 6,4 % de l'emplacement rare, pas plus.
    expect(terrainsRares / n).toBeGreaterThan(0.035);
    expect(terrainsRares / n).toBeLessThan(0.095);
  });

  it('donne une place aux mythiques sans bordure (Le Hobbit)', () => {
    const profil = PROFILS.get('hob');
    expect(profil).toBeDefined();
    if (profil === undefined) return;
    const cartes = cartesFictives(profil);
    const mythiqueSansBordure = cartes.find(
      (c) =>
        c.rarity === 'mythic' &&
        c.borderColor === 'borderless' &&
        c.typeLine.startsWith('Creature'),
    );
    expect(mythiqueSansBordure).toBeDefined();
    if (mythiqueSansBordure === undefined) return;
    for (const label of ['Joker', 'Rare ou mythique', 'Carte brillante']) {
      const slot = profil.slots.find((s) => s.label === label);
      const admise = slot?.options.some((option) =>
        optionCandidates(option, profil.set, cartes).includes(mythiqueSansBordure),
      );
      expect(admise, label).toBe(true);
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
        // Les communes de base ont une bordure et ne sont pas des terrains.
        if (sortie.slot === 'Communes') {
          expect(carte.borderColor).not.toBe('borderless');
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
});
