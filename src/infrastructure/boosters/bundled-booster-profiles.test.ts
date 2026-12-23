import { describe, expect, it } from 'vitest';
import type { Card, Rarity } from '../../domain/cards/card';
import { boosterSize, type BoosterProfile } from '../../domain/boosters/booster-profile';
import { emptyOptions, openBoosters, optionCandidates } from '../../domain/boosters/open-booster';
import { makeCard } from '../../test/fixtures';
import { bundledBoosterProfiles } from './booster-profiles';

/*
 * Les vraies fiches de booster-profiles/, ouvertes sur des extensions fictives de la forme des
 * vraies : pour chaque famille d'impressions, ses numéros de collection, son nombre de cartes
 * par rareté, sa bordure, ses effets de cadre, et si la source la met dans un Play Booster.
 * Seuls des nombres, des numéros et des noms d'attributs sont repris ici (relevés le
 * 23 décembre 2026 sur les fiches anglaises de Scryfall et dans les articles de Wizards) :
 * aucune carte réelle, aucun nom, aucun texte. Dans une plage, l'ordre des raretés est
 * simplifié ; les feuilles bonus qu'aucune fiche ne cite (HOC, SPE) ne sont pas décrites.
 */

const PROFILS = bundledBoosterProfiles();

type Sorte = 'sort' | 'terrain' | 'base';

const LIGNES_DE_TYPE: Record<Sorte, string> = {
  sort: 'Creature — Bear',
  terrain: 'Land',
  base: 'Basic Land — Forest',
};

/** Une famille d'impressions : une suite de numéros de collection aux mêmes attributs. */
interface Famille {
  nom: string;
  /** Extension, si ce n'est pas celle de la fiche (feuille bonus). */
  set?: string;
  /** Premier numéro de collection ; les cartes se suivent. */
  de: number;
  /**
   * Les cartes, dans l'ordre des numéros : combien, de quelle rareté et, si ce ne sont pas des
   * sorts, de quelle sorte (« 5 common terrain, 1 rare terrain, 5 common base »).
   */
  cartes: string;
  bordure?: 'black' | 'borderless';
  effets?: string[];
  integrale?: boolean;
  /**
   * Autres impressions de cartes de base (même carte, même rareté, même sorte) : chaque
   * famille reprend les cartes de base suivantes, et revient aux premières quand il n'en reste
   * plus (une carte a alors plusieurs variantes).
   */
  variante?: boolean;
  /** Variantes des mêmes cartes qu'une autre famille (ses doubles brillants). */
  doubleDe?: string;
  /** Réservée à un autre produit : la source ne la met pas dans un Play Booster. */
  reservee?: boolean;
}

interface ExtensionFictive {
  set: string;
  familles: Famille[];
  /** Vrai pour les familles que Scryfall marque « dans les boosters ». */
  marquee: (famille: Famille) => boolean;
  /**
   * Ce que la source met dans chaque emplacement : le nombre de cartes de chaque famille, écrit
   * à la main d'après l'article (« base 59, scene 2 »). Les possibilités brillantes d'un
   * emplacement qui en a des deux sortes ont leur ligne (« Terrain (brillant) »).
   */
  parEmplacement: Record<string, string>;
  /**
   * Possibilités qu'on sait sans carte sur les vraies fiches, en attendant une décision (voir
   * `docs/versions/v0.5.0.md`) : emplacement et poids. Toute autre possibilité vide est une
   * faute de la fiche.
   */
  videsConnues?: string[];
}

const RARETES = ['common', 'uncommon', 'rare', 'mythic'] as const satisfies readonly Rarity[];
const SORTES: readonly Sorte[] = ['sort', 'terrain', 'base'];

/** Lit la composition d'une famille : « 2 common, 1 rare terrain » → [[2, 'common', 'sort'], …]. */
function composition(cartes: string): [nombre: number, rarete: Rarity, sorte: Sorte][] {
  if (cartes === '') return [];
  return cartes.split(', ').map((groupe) => {
    const [nombre, rarete, sorte = 'sort'] = groupe.split(' ');
    const rarity = RARETES.find((r) => r === rarete);
    const sorteLue = SORTES.find((x) => x === sorte);
    if (rarity === undefined || sorteLue === undefined || !/^\d+$/.test(nombre ?? '')) {
      throw new Error(`composition illisible : « ${groupe} »`);
    }
    return [Number(nombre), rarity, sorteLue];
  });
}

interface Fictive {
  cartes: Card[];
  /** La famille de chaque carte, par identifiant. */
  familleDe: Map<string, Famille>;
}

function extensionFictive(ext: ExtensionFictive): Fictive {
  const cartes: Card[] = [];
  const familleDe = new Map<string, Famille>();
  /** Cartes de base de l'extension de la fiche, par rareté et sorte : celles qu'une variante reprend. */
  const deBase = new Map<string, Card[]>();
  const suivante = new Map<string, number>();
  /** Les cartes de base reprises par chaque famille de variantes, dans l'ordre. */
  const reprises = new Map<string, Card[]>();
  for (const famille of ext.familles) {
    const set = famille.set ?? ext.set;
    const double = famille.doubleDe === undefined ? undefined : reprises.get(famille.doubleDe);
    if (famille.doubleDe !== undefined && double === undefined) {
      throw new Error(`famille ${famille.doubleDe} inconnue`);
    }
    const prises: Card[] = [];
    let numero = famille.de;
    for (const [nombre, rarity, sorte] of composition(famille.cartes)) {
      for (let i = 0; i < nombre; i++) {
        const id = `${set}-${String(numero)}`;
        const groupe = `${rarity}/${sorte}`;
        let base: Card | undefined;
        if (double !== undefined) {
          base = double[prises.length];
        } else if (famille.variante === true) {
          const candidates = deBase.get(groupe) ?? [];
          const rang = suivante.get(groupe) ?? 0;
          base = candidates[rang % candidates.length];
          suivante.set(groupe, rang + 1);
        }
        if ((double !== undefined || famille.variante === true) && base === undefined) {
          throw new Error(`${famille.nom} : pas de carte de base ${groupe}`);
        }
        const carte = makeCard({
          id,
          oracleId: base?.oracleId ?? `oracle-${id}`,
          name: base?.name ?? id,
          set,
          collectorNumber: String(numero),
          rarity,
          typeLine: LIGNES_DE_TYPE[sorte],
          borderColor: famille.bordure ?? 'black',
          frameEffects: famille.effets ?? [],
          fullArt: famille.integrale ?? false,
          booster: ext.marquee(famille),
        });
        cartes.push(carte);
        familleDe.set(id, famille);
        if (base !== undefined) prises.push(base);
        else if (set === ext.set && sorte !== 'base') {
          deBase.set(groupe, [...(deBase.get(groupe) ?? []), carte]);
        }
        numero++;
      }
    }
    reprises.set(famille.nom, prises);
  }
  // Jamais dans un booster : un jeton, quel que soit son numéro.
  cartes.push(
    makeCard({
      id: `${ext.set}-jeton`,
      set: ext.set,
      collectorNumber: '1',
      layout: 'token',
      typeLine: 'Token Creature — Bear',
      booster: ext.marquee({ nom: 'jeton', de: 1, cartes: '' }),
    }),
  );
  return { cartes, familleDe };
}

/*
 * The Hobbit : Scryfall n'y marque aucune carte « dans les boosters ». Les doubles surge foil
 * et les terrains saisonniers ont exactement les attributs d'une famille des Play Boosters.
 */
const HOBBIT: ExtensionFictive = {
  set: 'hob',
  familles: [
    {
      nom: 'base',
      de: 1,
      cartes: '59 common, 55 uncommon, 51 rare, 15 mythic',
    },
    // 181 à 188 : deux terrains rares, cinq terrains bicolores communs et, au numéro 184, le
    // terrain commun qui n'est pas bicolore (la soixantième commune).
    {
      nom: 'terrains',
      de: 181,
      cartes: '1 rare terrain, 5 common terrain, 1 rare terrain, 1 common terrain',
    },
    { nom: 'terrains-de-base', de: 189, cartes: '5 common base' },
    { nom: 'journey', de: 194, cartes: '5 common base', integrale: true },
    {
      nom: 'scene',
      de: 199,
      cartes: '2 common, 4 uncommon, 8 rare, 1 rare terrain',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
    },
    {
      nom: 'dragon-hoard',
      de: 214,
      cartes: '6 uncommon, 10 rare, 1 rare terrain, 8 mythic',
      bordure: 'borderless',
      effets: ['showcase'],
      variante: true,
    },
    {
      nom: 'book-cover',
      de: 239,
      cartes: '3 rare, 1 rare terrain, 6 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
    },
    // Tout ce qui suit est réservé à d'autres produits (Collector Boosters, Prerelease Packs,
    // Bundles, Gift Bundles).
    {
      nom: 'gleaming-gold',
      de: 249,
      cartes: '1 mythic',
      integrale: true,
      variante: true,
      reservee: true,
    },
    {
      nom: 'dragon-hoard-surge',
      de: 250,
      cartes: '6 uncommon, 10 rare, 1 rare terrain, 8 mythic',
      bordure: 'borderless',
      effets: ['showcase'],
      doubleDe: 'dragon-hoard',
      reservee: true,
    },
    {
      nom: 'book-cover-surge',
      de: 275,
      cartes: '3 rare, 1 rare terrain, 6 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      doubleDe: 'book-cover',
      reservee: true,
    },
    {
      nom: 'etendue',
      de: 285,
      cartes: '26 rare, 2 mythic',
      effets: ['extendedart'],
      variante: true,
      reservee: true,
    },
    {
      nom: 'saisons',
      de: 313,
      cartes: '4 common base',
      integrale: true,
      reservee: true,
    },
    {
      nom: 'saisons-surge',
      de: 317,
      cartes: '4 common base',
      integrale: true,
      reservee: true,
    },
    { nom: 'promo-bundle', de: 321, cartes: '1 rare', variante: true, reservee: true },
  ],
  marquee: () => false,
  // « terrains 1 » : la soixantième commune ; « terrains 2 » et « 3 » : avec les deux terrains
  // rares de l'extension principale ; « terrains 5 » : les cinq terrains bicolores communs.
  parEmplacement: {
    Communes: 'base 59, terrains 1, scene 2',
    'Peu communes': 'base 55, scene 4, dragon-hoard 6',
    Joker: 'base 180, terrains 3, scene 15, dragon-hoard 25, book-cover 10',
    'Rare ou mythique': 'base 66, terrains 2, scene 9, dragon-hoard 19, book-cover 10',
    'Carte brillante': 'base 180, terrains 3, scene 15, dragon-hoard 25, book-cover 10',
    Terrain: 'terrains 5, terrains-de-base 5, journey 5',
    'Terrain (brillant)': 'terrains 5, terrains-de-base 5, journey 5',
  },
};

/*
 * Star Trek : Scryfall n'y marque aucune carte non plus, ni dans la feuille Stardates (SDS).
 * Les dix terrains choc sont dans l'extension principale au cadre normal (parmi ses quinze
 * terrains rares) ; les terrains choc LCARS sont leurs variantes.
 */
const STAR_TREK: ExtensionFictive = {
  set: 'trk',
  familles: [
    {
      nom: 'base',
      de: 1,
      cartes: '80 common, 105 uncommon, 65 rare, 24 mythic',
    },
    // 275 à 306 : dix terrains bicolores communs (neuf jusqu'à 302, un entre 304 et 306), le
    // terrain commun qui n'est pas bicolore au numéro 303 (la quatre-vingt-unième commune),
    // cinq terrains peu communs, quinze rares et un mythique.
    {
      nom: 'terrains',
      de: 275,
      cartes:
        '9 common terrain, 5 uncommon terrain, 13 rare terrain, 1 mythic terrain, 1 common terrain, 1 rare terrain, 1 common terrain, 1 rare terrain',
    },
    { nom: 'away-team', de: 307, cartes: '5 common base', integrale: true },
    { nom: 'holodeck', de: 312, cartes: '5 common base', integrale: true },
    { nom: 'terrains-de-base', de: 317, cartes: '10 common base' },
    // 327 à 331 : sans bordure, brillantes seulement, citées dans aucun emplacement.
    {
      nom: 'sans-bordure-brillantes',
      de: 327,
      cartes: '2 uncommon, 2 rare, 1 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      integrale: true,
      variante: true,
      reservee: true,
    },
    {
      nom: 'terrains-sans-bordure',
      de: 332,
      cartes: '5 rare terrain, 1 mythic terrain',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
    },
    {
      nom: 'scene',
      de: 338,
      cartes: '10 uncommon, 7 rare, 1 rare terrain, 7 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
    },
    {
      nom: 'lcars',
      de: 363,
      cartes: '7 uncommon, 14 rare, 8 mythic',
      effets: ['showcase'],
      variante: true,
    },
    {
      nom: 'choc-lcars',
      de: 392,
      cartes: '10 rare terrain',
      effets: ['showcase'],
      integrale: true,
      variante: true,
    },
    {
      nom: 'classic-enterprise',
      de: 402,
      cartes: '5 uncommon, 13 rare, 6 mythic',
      effets: ['showcase'],
      variante: true,
    },
    {
      nom: 'klingon',
      de: 426,
      cartes: '1 common, 6 uncommon, 3 rare',
      effets: ['showcase'],
      variante: true,
    },
    // 436 à 445 (écriture klingonne) : ni en anglais ni en français, jamais chargées.
    // Tout ce qui suit est réservé à d'autres produits.
    {
      nom: 'etendue',
      de: 446,
      cartes: '28 rare, 8 mythic',
      effets: ['extendedart'],
      variante: true,
      reservee: true,
    },
    {
      nom: 'away-team-surge',
      de: 482,
      cartes: '5 common base',
      integrale: true,
      reservee: true,
    },
    {
      nom: 'choc-lcars-surge',
      de: 487,
      cartes: '10 rare terrain',
      effets: ['showcase'],
      integrale: true,
      doubleDe: 'choc-lcars',
      reservee: true,
    },
    {
      nom: 'lcars-surge',
      de: 497,
      cartes: '7 uncommon, 14 rare, 8 mythic',
      effets: ['showcase'],
      doubleDe: 'lcars',
      reservee: true,
    },
    {
      nom: 'classic-enterprise-surge',
      de: 526,
      cartes: '5 uncommon, 13 rare, 6 mythic',
      effets: ['showcase'],
      doubleDe: 'classic-enterprise',
      reservee: true,
    },
    {
      nom: 'promos-beam-me-up',
      de: 550,
      cartes: '5 rare, 3 mythic',
      bordure: 'borderless',
      effets: ['showcase'],
      variante: true,
      reservee: true,
    },
    { nom: 'promo-bundle', de: 558, cartes: '1 rare', variante: true, reservee: true },
    { nom: 'terrains-de-base-surge', de: 559, cartes: '10 common base', reservee: true },
    {
      nom: 'communes-surge',
      de: 569,
      cartes: '3 common, 3 common terrain, 5 uncommon',
      variante: true,
      reservee: true,
    },
    {
      nom: 'signees',
      de: 1701,
      cartes: '7 mythic',
      bordure: 'borderless',
      variante: true,
      reservee: true,
    },
    {
      nom: 'stardates',
      set: 'sds',
      de: 1,
      cartes: '30 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
    },
  ],
  marquee: () => false,
  // « terrains » : la quatre-vingt-unième commune (1), les cinq terrains peu communs, les
  // quinze rares et le mythique de l'extension principale (22 avec elle), ou les dix terrains
  // bicolores communs. Joker et carte brillante : aucune peu commune classic Enterprise.
  parEmplacement: {
    Communes: 'base 80, terrains 1, klingon 1',
    'Commune ou Stardates': 'base 80, terrains 1, klingon 1, stardates 30',
    'Peu communes': 'base 105, terrains 5, scene 10, lcars 7, classic-enterprise 5, klingon 6',
    Joker:
      'base 274, terrains 22, terrains-sans-bordure 6, scene 25, lcars 29, choc-lcars 10, classic-enterprise 19, klingon 10',
    'Rare ou mythique':
      'base 89, terrains 16, terrains-sans-bordure 6, scene 15, lcars 22, choc-lcars 10, classic-enterprise 19, klingon 3',
    'Carte brillante':
      'base 274, terrains 22, terrains-sans-bordure 6, scene 25, lcars 29, choc-lcars 10, classic-enterprise 19, klingon 10',
    Terrain: 'terrains 10, away-team 5, holodeck 5, terrains-de-base 10',
    'Terrain (brillant)': 'terrains 10, away-team 5, holodeck 5, terrains-de-base 10',
  },
};

/*
 * Spider-Man : Scryfall y marque « dans les boosters » les numéros 1 à 198 et eux seuls, pas
 * même les variantes que la source met dans les Play Boosters. La feuille bonus MAR compte
 * cent cartes de mêmes attributs, aucune marquée : les quarante premières sont celles de
 * Spider-Man, les soixante suivantes sont sorties avec une autre extension.
 */
const SPIDER_MAN: ExtensionFictive = {
  set: 'spm',
  familles: [
    {
      nom: 'base',
      de: 1,
      cartes: '59 common, 54 uncommon, 49 rare, 15 mythic',
    },
    // Une carte de base dont toutes les impressions sont sans bordure ; celle-ci est la principale.
    {
      nom: 'base-sans-bordure',
      de: 178,
      cartes: '1 rare',
      bordure: 'borderless',
      effets: ['inverted'],
    },
    // 179 à 188 : cinq terrains bicolores communs (181 et 183 à 186) et, au numéro 188, le
    // terrain commun qui n'est pas bicolore (la soixantième commune).
    {
      nom: 'terrains',
      de: 179,
      cartes:
        '1 uncommon terrain, 1 rare terrain, 1 common terrain, 1 rare terrain, 4 common terrain, 1 rare terrain, 1 common terrain',
    },
    { nom: 'spiderweb', de: 189, cartes: '5 common base', integrale: true },
    { nom: 'terrains-de-base', de: 194, cartes: '5 common base' },
    {
      nom: 'scene',
      de: 199,
      cartes: '3 uncommon, 3 rare, 1 rare terrain, 2 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
    },
    {
      nom: 'web-slinger',
      de: 208,
      cartes: '7 rare, 3 mythic',
      bordure: 'borderless',
      effets: ['showcase', 'inverted'],
      variante: true,
    },
    {
      nom: 'panel',
      de: 218,
      cartes: '10 rare, 4 mythic',
      bordure: 'borderless',
      effets: ['showcase', 'inverted'],
      variante: true,
    },
    // Tout ce qui suit est réservé à d'autres produits ; 232 à 243 sont sans bordure aussi.
    {
      nom: 'classic-comic',
      de: 232,
      cartes: '3 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
      reservee: true,
    },
    {
      nom: 'costume-change',
      de: 235,
      cartes: '7 rare',
      bordure: 'borderless',
      effets: ['inverted'],
      variante: true,
      reservee: true,
    },
    {
      nom: 'vedettes',
      de: 242,
      cartes: '2 mythic',
      bordure: 'borderless',
      variante: true,
      reservee: true,
    },
    {
      nom: 'etendue',
      de: 244,
      cartes: '31 rare, 2 rare terrain, 7 mythic, 1 rare',
      effets: ['extendedart'],
      variante: true,
      reservee: true,
    },
    {
      nom: 'promos-bundle',
      de: 285,
      cartes: '1 rare, 1 mythic',
      variante: true,
      reservee: true,
    },
    {
      nom: 'source-material',
      set: 'mar',
      de: 1,
      cartes: '40 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      integrale: true,
    },
    {
      nom: 'source-material-autre-extension',
      set: 'mar',
      de: 41,
      cartes: '60 mythic',
      bordure: 'borderless',
      effets: ['inverted'],
      integrale: true,
      reservee: true,
    },
  ],
  marquee: (famille) => famille.set === undefined && famille.de <= 198,
  // Les variantes sans bordure de Spider-Man ne sont pas marquées « dans les boosters ».
  videsConnues: [
    'Peu communes 3',
    'Joker 1.3',
    'Rare ou mythique 4.3',
    'Rare ou mythique 0.3',
    'Carte brillante 1.2',
  ],
  // Sans les variantes, que Scryfall ne marque pas (voir `SPIDER_MAN_MARQUE`). « terrains » :
  // la soixantième commune (1), le terrain peu commun, les trois rares (5 avec eux), ou les
  // cinq terrains bicolores communs.
  parEmplacement: {
    Communes: 'base 59, terrains 1',
    'Commune ou source material': 'base 59, terrains 1, source-material 40',
    'Peu communes': 'base 54, terrains 1',
    Joker: 'base 177, base-sans-bordure 1, terrains 5',
    'Rare ou mythique': 'base 64, base-sans-bordure 1, terrains 3',
    'Carte brillante': 'base 177, base-sans-bordure 1, terrains 5',
    Terrain: 'terrains 5, spiderweb 5, terrains-de-base 5',
    'Terrain (brillant)': 'terrains 5, spiderweb 5, terrains-de-base 5',
  },
};

/** Ce que la source met dans chaque emplacement de Spider-Man, variantes comprises. */
const SPIDER_MAN_MARQUE: Record<string, string> = {
  ...SPIDER_MAN.parEmplacement,
  'Peu communes': 'base 54, terrains 1, scene 3',
  Joker: 'base 177, base-sans-bordure 1, terrains 5, scene 9, web-slinger 10, panel 14',
  'Rare ou mythique': 'base 64, base-sans-bordure 1, terrains 3, scene 6, web-slinger 10, panel 14',
  'Carte brillante': 'base 177, base-sans-bordure 1, terrains 5, scene 9, web-slinger 10, panel 14',
};

const EXTENSIONS = [HOBBIT, STAR_TREK, SPIDER_MAN];

function fiche(set: string): BoosterProfile {
  const profil = PROFILS.get(set);
  if (profil === undefined) throw new Error(`pas de fiche ${set}`);
  return profil;
}

/**
 * Part d'un emplacement (en pourcentage) qui revient aux cartes choisies : chaque possibilité
 * qui a des cartes compte pour son poids, partagé également entre ses cartes. C'est le taux
 * « par emplacement » que publie la source, calculé sans tirage. Avec `brillant`, seules les
 * sorties brillantes (ou seules les non brillantes) des cartes choisies sont comptées, toujours
 * sur l'emplacement entier : « non-foil (13.3%) or traditional foil (3.3%) ».
 */
function part(
  profil: BoosterProfile,
  cartes: readonly Card[],
  emplacement: string,
  choisie: (carte: Card) => boolean,
  brillant?: boolean,
): number {
  const slot = profil.slots.find((s) => s.label === emplacement);
  if (slot === undefined) throw new Error(`pas d’emplacement ${emplacement}`);
  const options = slot.options
    .map((option) => ({ option, admises: optionCandidates(option, profil.set, cartes) }))
    .filter((o) => o.admises.length > 0);
  const total = options.reduce((somme, o) => somme + o.option.weight, 0);
  return options
    .filter((o) => brillant === undefined || (o.option.foil === true) === brillant)
    .reduce(
      (somme, o) =>
        somme +
        (100 * o.option.weight * o.admises.filter(choisie).length) / (total * o.admises.length),
      0,
    );
}

/**
 * Les cartes que chaque emplacement admet, comptées par famille : « base 59, scene 2 ». Les
 * possibilités brillantes d'un emplacement qui en a des deux sortes sont comptées à part
 * (« Terrain (brillant) »).
 */
function admisesParEmplacement(
  profil: BoosterProfile,
  ext: ExtensionFictive,
  { cartes, familleDe }: Fictive,
): Record<string, string> {
  const lu: Record<string, string> = {};
  for (const slot of profil.slots) {
    const mixte = new Set(slot.options.map((option) => option.foil === true)).size > 1;
    for (const foil of [false, true]) {
      const options = slot.options.filter((option) => (option.foil === true) === foil);
      if (options.length === 0) continue;
      const admises = new Set(options.flatMap((o) => optionCandidates(o, profil.set, cartes)));
      const compte = new Map<string, number>();
      for (const carte of admises) {
        const nom = familleDe.get(carte.id)?.nom ?? 'inconnue';
        compte.set(nom, (compte.get(nom) ?? 0) + 1);
      }
      lu[mixte && foil ? `${slot.label} (brillant)` : slot.label] = ext.familles
        .filter((famille) => compte.has(famille.nom))
        .map((famille) => `${famille.nom} ${String(compte.get(famille.nom))}`)
        .join(', ');
    }
  }
  return lu;
}

/** Le taux calculé est le taux publié, aux arrondis de la source près. */
function attendre(taux: number, publie: number): void {
  expect(taux).toBeGreaterThan(publie - 0.1);
  expect(taux).toBeLessThan(publie + 0.1);
}

/** Les familles de l'extension principale (« from the main set »), terrains compris. */
const PRINCIPALES = ['base', 'base-sans-bordure', 'terrains'];

/** Une sélection de cartes, et le nom qui la désigne dans un message d'échec. */
type Groupe = readonly [nom: string, choisie: (carte: Card) => boolean];

/**
 * Des groupes que la source dit tous « less than 1% » dans un emplacement, sans chiffre : la
 * fiche leur donne le reste à 100 % des taux publiés, au prorata du nombre de cartes. Chaque
 * groupe reste donc sous 1 %, leur somme est ce reste, et une carte y sort au même taux quel
 * que soit son groupe (au millième de point près : les poids sont écrits à quatre décimales).
 */
function attendreAuProrata(
  profil: BoosterProfile,
  cartes: readonly Card[],
  emplacement: string,
  groupes: readonly Groupe[],
  reste: number,
): void {
  const taux = groupes.map(([, choisie]) => part(profil, cartes, emplacement, choisie));
  const total = taux.reduce((somme, t) => somme + t, 0);
  const nombre = groupes.reduce((n, [, choisie]) => n + cartes.filter(choisie).length, 0);
  attendre(total, reste);
  groupes.forEach(([nom, choisie], rang) => {
    const message = `${emplacement} : ${nom}`;
    expect(taux[rang], message).toBeLessThan(1);
    expect((taux[rang] ?? 0) / cartes.filter(choisie).length, message).toBeCloseTo(
      total / nombre,
      3,
    );
  });
}

describe('fiches de boosters livrées avec l’appli', () => {
  it('couvre les extensions sourcées, chacune avec sa forme réelle', () => {
    expect([...PROFILS.keys()].sort()).toEqual(['hob', 'spm', 'trk']);
    expect(EXTENSIONS.map((e) => e.set).sort()).toEqual([...PROFILS.keys()].sort());
  });

  describe.each(EXTENSIONS)('$set', (ext) => {
    const profil = fiche(ext.set);
    const fictive = extensionFictive(ext);
    const { cartes, familleDe } = fictive;
    const parId = new Map(cartes.map((c) => [c.id, c]));
    const reservee = (carte: Card) => familleDe.get(carte.id)?.reservee === true;
    const candidates = (lot: readonly Card[]) =>
      profil.slots.flatMap((slot) =>
        slot.options.flatMap((option) => optionCandidates(option, profil.set, lot)),
      );

    it('donne 14 cartes, des poids positifs, une source et des notes', () => {
      expect(boosterSize(profil)).toBe(14);
      for (const slot of profil.slots) {
        for (const option of slot.options) expect(option.weight).toBeGreaterThan(0);
      }
      expect(new URL(profil.source).hostname).toBe('magic.wizards.com');
      expect(profil.notes?.length).toBeGreaterThan(0);
    });

    it('cite dans ses notes chaque numéro qui borne une plage', () => {
      // Une plage de numéros est une donnée relevée à la main : elle a sa source dans `notes`.
      const cites = new Set(profil.notes?.match(/\d+/g) ?? []);
      for (const slot of profil.slots) {
        for (const { collectorNumbers: plage } of slot.options) {
          if (plage === undefined) continue;
          expect(cites, `${slot.label} : ${String(plage.from)}`).toContain(String(plage.from));
          expect(cites, `${slot.label} : ${String(plage.to)}`).toContain(String(plage.to));
        }
      }
    });

    it('trouve des cartes pour chaque possibilité de la fiche', () => {
      // Une possibilité sans carte ne sort jamais : son poids, publié par la source, est
      // perdu au profit des autres. C'est ce qui arrive quand la fiche suppose une bordure,
      // un cadre ou des numéros que les fiches de Scryfall ne disent pas.
      const vides = emptyOptions(profil, cartes).map(
        ({ slot, option }) => `${slot} ${String(option.weight)}`,
      );
      expect(vides).toEqual(ext.videsConnues ?? []);
    });

    it('n’admet aucune impression réservée à un autre produit', () => {
      const admises = candidates(cartes).filter(reservee);
      expect(admises.map((c) => `${c.set} ${c.collectorNumber}`)).toEqual([]);
    });

    it('admet chaque impression que la source met dans un Play Booster', () => {
      const admises = new Set(candidates(cartes));
      const absentes = cartes.filter(
        (c) => c.layout !== 'token' && !reservee(c) && !admises.has(c),
      );
      // Seules manquent les variantes des possibilités qu'on sait vides.
      const attendues = ext.videsConnues === undefined ? [] : ['scene', 'web-slinger', 'panel'];
      expect([...new Set(absentes.map((c) => familleDe.get(c.id)?.nom))]).toEqual(attendues);
    });

    it('admet dans chaque emplacement toutes les cartes de chaque famille que la source y met', () => {
      // « Admet chaque impression » se contente d'une possibilité n'importe où dans la fiche,
      // et les taux se vérifient par famille : une plage qui ampute une famille dans un seul
      // emplacement (Dragon hoard à partir de 217 au lieu de 214 dans « Peu communes »)
      // passait les deux. Ici, chaque emplacement est compté carte par carte.
      expect(admisesParEmplacement(profil, ext, fictive)).toEqual(ext.parEmplacement);
    });

    it('range chaque carte dans une seule possibilité par emplacement', () => {
      // Une carte admise par deux possibilités d'un emplacement y sortirait à deux taux.
      for (const slot of profil.slots) {
        for (const foil of [false, true]) {
          const admises = slot.options
            .filter((option) => (option.foil === true) === foil)
            .flatMap((option) => optionCandidates(option, profil.set, cartes));
          expect(new Set(admises).size, slot.label).toBe(admises.length);
        }
      }
    });

    it('ouvre des boosters de 14 cartes qui respectent les filtres de chaque emplacement', () => {
      // Les cartes admises par chaque possibilité, calculées une seule fois.
      const admises = new Map(
        profil.slots.flatMap((slot) =>
          slot.options.map(
            (option) => [option, new Set(optionCandidates(option, profil.set, cartes))] as const,
          ),
        ),
      );
      for (const booster of openBoosters(profil, cartes, ext.set, 300)) {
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
          expect(reservee(carte), carte.id).toBe(false);
          expect(carte.layout).not.toBe('token');
        }
        // Une rare ou mythique, une carte brillante, un terrain.
        const rare = booster.find((c) => c.slot === 'Rare ou mythique');
        expect(['rare', 'mythic']).toContain(parId.get(rare?.cardId ?? '')?.rarity);
        expect(booster.find((c) => c.slot === 'Carte brillante')?.foil).toBe(true);
        const terrain = parId.get(booster.find((c) => c.slot === 'Terrain')?.cardId ?? '');
        expect(terrain?.typeLine).toMatch(/\bLand\b/);
        // Les petits groupes (une seule commune à cadre Klingon, deux communes scene) ne
        // redonnent pas une carte déjà sortie, même sous une autre impression.
        const nonBrillantes = booster
          .filter((c) => !c.foil)
          .map((c) => parId.get(c.cardId)?.oracleId ?? c.cardId);
        expect(new Set(nonBrillantes).size).toBe(nonBrillantes.length);
      }
    });

    it('n’ouvre rien de réservé même si aucune carte n’est marquée « dans les boosters »', () => {
      // Extension récente : Scryfall laisse toutes ses impressions (et celles de sa feuille
      // bonus) à `booster: false`. Toutes les cartes comptent alors, et seules les plages de
      // numéros écartent les impressions des autres produits.
      const sansMarque = cartes.map((c) => ({ ...c, lang: 'fr', booster: false }));
      expect(emptyOptions(profil, sansMarque)).toEqual([]);
      expect(candidates(sansMarque).filter(reservee)).toEqual([]);
      for (const booster of openBoosters(profil, sansMarque, `${ext.set}-vf`, 6)) {
        expect(booster).toHaveLength(14);
        for (const sortie of booster) expect(parId.get(sortie.cardId)?.layout).not.toBe('token');
      }
    });

    it('ne sort pas une rare qui a une variante deux fois plus souvent que les autres', () => {
      const rares = cartes.filter(
        (c) => c.rarity === 'rare' && familleDe.get(c.id)?.nom === 'base',
      );
      const avecVariante = rares.find((r) =>
        cartes.some((c) => c.id !== r.id && c.oracleId === r.oracleId && !reservee(c)),
      );
      const sansVariante = rares.find(
        (r) => !cartes.some((c) => c.id !== r.id && c.oracleId === r.oracleId && !reservee(c)),
      );
      expect(avecVariante).toBeDefined();
      expect(sansVariante).toBeDefined();
      const taux = (carte: Card | undefined, toutesImpressions: boolean) =>
        part(profil, cartes, 'Rare ou mythique', (c) =>
          toutesImpressions ? c.oracleId === carte?.oracleId : c.id === carte?.id,
        );
      // Sa version de base sort comme toute autre rare de base…
      expect(taux(avecVariante, false)).toBeCloseTo(taux(sansVariante, false), 6);
      // … et ses variantes lui ajoutent leur propre taux, loin du double.
      expect(taux(avecVariante, true)).toBeLessThan(1.4 * taux(sansVariante, true));
    });
  });

  it('tire chaque famille à son taux publié (The Hobbit)', () => {
    const profil = fiche('hob');
    const { cartes, familleDe } = extensionFictive(HOBBIT);
    const de =
      (nom: string, rarity?: Rarity) =>
      (carte: Card): boolean =>
        familleDe.get(carte.id)?.nom === nom && (rarity === undefined || carte.rarity === rarity);
    const numero = (n: number) => (carte: Card) => carte.collectorNumber === String(n);
    const principale = (rarity: Rarity) => (carte: Card) =>
      PRINCIPALES.includes(familleDe.get(carte.id)?.nom ?? '') && carte.rarity === rarity;
    const groupe = (nom: string, rarity: Rarity): Groupe => [`${nom} ${rarity}`, de(nom, rarity)];
    attendre(part(profil, cartes, 'Communes', de('scene')), 7.8);
    attendre(part(profil, cartes, 'Peu communes', de('dragon-hoard')), 10.9);
    attendre(part(profil, cartes, 'Peu communes', de('scene')), 5.5);
    // « A rare (82.9%) or mythic rare (11.1%) card from the main set ».
    attendre(part(profil, cartes, 'Rare ou mythique', principale('rare')), 82.9);
    attendre(part(profil, cartes, 'Rare ou mythique', principale('mythic')), 11.1);
    attendre(part(profil, cartes, 'Rare ou mythique', de('scene', 'rare')), 1.8);
    attendre(part(profil, cartes, 'Rare ou mythique', de('dragon-hoard', 'rare')), 2.3);
    // Mythiques Dragon hoard, rares et mythiques book cover : « less than 1% » ; le reste à
    // 100 % (1,9 %) partagé au prorata, donc une rare book cover au taux d'une mythique.
    attendreAuProrata(
      profil,
      cartes,
      'Rare ou mythique',
      [
        groupe('dragon-hoard', 'mythic'),
        groupe('book-cover', 'rare'),
        groupe('book-cover', 'mythic'),
      ],
      1.9,
    );
    // Joker : « A common (74.17%), uncommon (3.9%), rare (17.3%), or mythic rare (2.3%) card
    // from the main set » ; carte brillante : « common (59.8%), uncommon (29.3%), rare (7.1%),
    // or mythic rare (1%) ». Toutes les variantes y sont « less than 1% », rareté par rareté.
    const variantes = [
      groupe('scene', 'common'),
      groupe('scene', 'uncommon'),
      groupe('scene', 'rare'),
      groupe('dragon-hoard', 'uncommon'),
      groupe('dragon-hoard', 'rare'),
      groupe('dragon-hoard', 'mythic'),
      groupe('book-cover', 'rare'),
      groupe('book-cover', 'mythic'),
    ];
    attendre(part(profil, cartes, 'Joker', principale('common')), 74.17);
    attendre(part(profil, cartes, 'Joker', principale('uncommon')), 3.9);
    attendre(part(profil, cartes, 'Joker', principale('rare')), 17.3);
    attendre(part(profil, cartes, 'Joker', principale('mythic')), 2.3);
    attendreAuProrata(profil, cartes, 'Joker', variantes, 2.33);
    attendre(part(profil, cartes, 'Carte brillante', principale('common')), 59.8);
    attendre(part(profil, cartes, 'Carte brillante', principale('uncommon')), 29.3);
    attendre(part(profil, cartes, 'Carte brillante', principale('rare')), 7.1);
    attendre(part(profil, cartes, 'Carte brillante', principale('mythic')), 1);
    attendreAuProrata(profil, cartes, 'Carte brillante', variantes, 2.8);
    // Terrain : « non-foil (13.3%) or traditional foil (3.3%) Middle-earth journey basic land »,
    // « non-foil (40%) or traditional foil (10%) common dual land », 5 terrains bicolores.
    attendre(part(profil, cartes, 'Terrain', de('journey')), 16.6);
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base')), 33.4);
    attendre(part(profil, cartes, 'Terrain', de('terrains')), 50);
    attendre(part(profil, cartes, 'Terrain', numero(182)), 10);
    expect(part(profil, cartes, 'Terrain', numero(184))).toBe(0);
    // La part brillante de chaque famille : « default frame basic land » 26,7 et 6,7 %.
    attendre(part(profil, cartes, 'Terrain', de('journey'), false), 13.3);
    attendre(part(profil, cartes, 'Terrain', de('journey'), true), 3.3);
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base'), false), 26.7);
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base'), true), 6.7);
    attendre(part(profil, cartes, 'Terrain', de('terrains'), false), 40);
    attendre(part(profil, cartes, 'Terrain', de('terrains'), true), 10);
    // La soixantième commune sort avec les communes, au taux de chacune : 92,2 % / 60.
    attendre(part(profil, cartes, 'Communes', numero(184)), 92.2 / 60);
    attendre(part(profil, cartes, 'Communes', numero(1)), 92.2 / 60);
  });

  it('tire chaque famille à son taux publié (Star Trek)', () => {
    const profil = fiche('trk');
    const { cartes, familleDe } = extensionFictive(STAR_TREK);
    const de =
      (nom: string, rarity?: Rarity) =>
      (carte: Card): boolean =>
        familleDe.get(carte.id)?.nom === nom && (rarity === undefined || carte.rarity === rarity);
    const numero = (n: number) => (carte: Card) => carte.collectorNumber === String(n);
    const principale = (rarity: Rarity) => (carte: Card) =>
      PRINCIPALES.includes(familleDe.get(carte.id)?.nom ?? '') && carte.rarity === rarity;
    const groupe = (nom: string, rarity: Rarity): Groupe => [`${nom} ${rarity}`, de(nom, rarity)];
    attendre(part(profil, cartes, 'Communes', de('klingon')), 2.9);
    attendre(part(profil, cartes, 'Communes', numero(303)), 97.1 / 81);
    attendre(part(profil, cartes, 'Commune ou Stardates', de('stardates')), 4);
    attendre(part(profil, cartes, 'Peu communes', de('scene')), 7.7);
    attendre(part(profil, cartes, 'Peu communes', de('lcars')), 4.6);
    attendre(part(profil, cartes, 'Peu communes', de('classic-enterprise')), 4.6);
    attendre(part(profil, cartes, 'Peu communes', de('klingon')), 5);
    // « A rare (80.1%) or mythic rare (12.4%) card from the main set » : 80 rares, terrains
    // compris, 1 % chacune.
    attendre(part(profil, cartes, 'Rare ou mythique', principale('rare')), 80.1);
    attendre(part(profil, cartes, 'Rare ou mythique', principale('mythic')), 12.4);
    const rareDeBase = cartes.find((c) => de('base', 'rare')(c));
    const terrainRare = cartes.find((c) => de('terrains', 'rare')(c));
    attendre(
      part(profil, cartes, 'Rare ou mythique', (c) => c.id === rareDeBase?.id),
      1,
    );
    attendre(
      part(profil, cartes, 'Rare ou mythique', (c) => c.id === terrainRare?.id),
      1,
    );
    attendre(part(profil, cartes, 'Rare ou mythique', de('terrains', 'rare')), 15);
    attendre(part(profil, cartes, 'Rare ou mythique', de('choc-lcars')), 1.4);
    attendre(part(profil, cartes, 'Rare ou mythique', de('lcars', 'rare')), 1.8);
    attendre(part(profil, cartes, 'Rare ou mythique', de('classic-enterprise', 'rare')), 1.5);
    attendre(part(profil, cartes, 'Rare ou mythique', de('scene', 'rare')), 1);
    attendre(part(profil, cartes, 'Rare ou mythique', de('terrains-sans-bordure', 'rare')), 1);
    expect(part(profil, cartes, 'Rare ou mythique', de('klingon'))).toBeLessThan(1);
    // Les mythiques des variantes : « less than 1% » pour chaque famille.
    for (const famille of ['scene', 'lcars', 'classic-enterprise', 'terrains-sans-bordure']) {
      const taux = part(profil, cartes, 'Rare ou mythique', de(famille, 'mythic'));
      expect(taux, famille).toBeGreaterThan(0);
      expect(taux, famille).toBeLessThan(1);
    }
    // Joker : « A common (20.8%), uncommon (54.1%), rare (16.7%), or mythic rare (2.6%) card
    // from the main set » ; carte brillante : « common (51.2%), uncommon (34.7%), rare (6.3%),
    // or mythic rare (1%) ». Peu communes des variantes : Klingon 1 %, scene 1,5 et 1,6 %, LCARS
    // 1 et 1,1 % ; aucune peu commune classic Enterprise d'après la source.
    const publies = {
      Joker: { common: 20.8, uncommon: 54.1, rare: 16.7, mythic: 2.6, scene: 1.5, lcars: 1 },
      'Carte brillante': {
        common: 51.2,
        uncommon: 34.7,
        rare: 6.3,
        mythic: 1,
        scene: 1.6,
        lcars: 1.1,
      },
    };
    // Les onze groupes « less than 1% » (76 cartes) se partagent le reste à 100 % au prorata :
    // 2,3 % au joker, 3,1 % à la carte brillante.
    const sousUnPourCent = [
      groupe('klingon', 'common'),
      groupe('klingon', 'rare'),
      groupe('scene', 'rare'),
      groupe('scene', 'mythic'),
      groupe('lcars', 'rare'),
      groupe('lcars', 'mythic'),
      groupe('classic-enterprise', 'rare'),
      groupe('classic-enterprise', 'mythic'),
      groupe('terrains-sans-bordure', 'rare'),
      groupe('terrains-sans-bordure', 'mythic'),
      groupe('choc-lcars', 'rare'),
    ];
    expect(sousUnPourCent.reduce((n, [, choisie]) => n + cartes.filter(choisie).length, 0)).toBe(
      76,
    );
    for (const [emplacement, publie] of Object.entries(publies)) {
      expect(part(profil, cartes, emplacement, de('classic-enterprise', 'uncommon'))).toBe(0);
      attendre(part(profil, cartes, emplacement, de('klingon', 'uncommon')), 1);
      attendre(part(profil, cartes, emplacement, de('scene', 'uncommon')), publie.scene);
      attendre(part(profil, cartes, emplacement, de('lcars', 'uncommon')), publie.lcars);
      for (const rarity of RARETES) {
        attendre(part(profil, cartes, emplacement, principale(rarity)), publie[rarity]);
      }
      attendreAuProrata(
        profil,
        cartes,
        emplacement,
        sousUnPourCent,
        emplacement === 'Joker' ? 2.3 : 3.1,
      );
    }
    // Terrain : terrains de base au cadre normal 26,7 + 6,7 %, holodeck et away team
    // 6,7 + 1,7 % chacun, terrains bicolores communs 40 + 10 %.
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base')), 33.4);
    attendre(part(profil, cartes, 'Terrain', de('holodeck')), 8.4);
    attendre(part(profil, cartes, 'Terrain', de('away-team')), 8.4);
    attendre(part(profil, cartes, 'Terrain', de('terrains', 'common')), 50);
    expect(part(profil, cartes, 'Terrain', numero(303))).toBe(0);
    // La part brillante de chaque famille.
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base'), false), 26.7);
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base'), true), 6.7);
    for (const famille of ['holodeck', 'away-team']) {
      attendre(part(profil, cartes, 'Terrain', de(famille), false), 6.7);
      attendre(part(profil, cartes, 'Terrain', de(famille), true), 1.7);
    }
    attendre(part(profil, cartes, 'Terrain', de('terrains', 'common'), false), 40);
    attendre(part(profil, cartes, 'Terrain', de('terrains', 'common'), true), 10);
  });

  it('tire chaque famille à son taux publié (Spider-Man)', () => {
    const profil = fiche('spm');
    const { cartes, familleDe } = extensionFictive(SPIDER_MAN);
    const de = (nom: string) => (carte: Card) => familleDe.get(carte.id)?.nom === nom;
    const numero = (n: number) => (carte: Card) =>
      carte.set === 'spm' && carte.collectorNumber === String(n);
    // « A non-foil source material card appears in every 1 of 24 Play Boosters. […] There are
    // 40 different source material cards. »
    attendre(part(profil, cartes, 'Commune ou source material', de('source-material')), 100 / 24);
    expect(
      part(profil, cartes, 'Commune ou source material', de('source-material-autre-extension')),
    ).toBe(0);
    expect(part(profil, cartes, 'Communes', (c) => c.set === 'mar')).toBe(0);
    // La carte de base sans bordure est tirée avec les rares de base, pas avec les variantes.
    expect(part(profil, cartes, 'Rare ou mythique', de('base-sans-bordure'))).toBeGreaterThan(0);
    // Terrain : bicolore commun 50 %, de base « spiderweb » 25 %, de base au cadre normal 25 %.
    attendre(part(profil, cartes, 'Terrain', de('terrains')), 50);
    attendre(part(profil, cartes, 'Terrain', numero(181)), 10);
    attendre(part(profil, cartes, 'Terrain', de('spiderweb')), 25);
    attendre(part(profil, cartes, 'Terrain', de('terrains-de-base')), 25);
    expect(part(profil, cartes, 'Terrain', numero(188))).toBe(0);
    // « This card is traditional foil 20% of the time » : 40 et 10 %, 20 et 5 %, 20 et 5 %.
    attendre(part(profil, cartes, 'Terrain', de('terrains'), false), 40);
    attendre(part(profil, cartes, 'Terrain', de('terrains'), true), 10);
    for (const famille of ['spiderweb', 'terrains-de-base']) {
      attendre(part(profil, cartes, 'Terrain', de(famille), false), 20);
      attendre(part(profil, cartes, 'Terrain', de(famille), true), 5);
    }
    // La soixantième commune sort avec les communes, au taux de chacune.
    attendre(part(profil, cartes, 'Communes', numero(188)), 100 / 60);
    attendre(part(profil, cartes, 'Communes', numero(1)), 100 / 60);
  });

  it('tirerait les variantes de Spider-Man à leur taux publié si elles étaient marquées', () => {
    // Le jour où les numéros 199 à 231 sortent, la plage écarte les impressions sans bordure
    // des Collector Boosters (232 à 243), que rien d'autre ne distingue.
    const profil = fiche('spm');
    const fictive = extensionFictive(SPIDER_MAN);
    const { cartes, familleDe } = fictive;
    const marquees = cartes.map((c) => (c.set === 'spm' ? { ...c, booster: true } : c));
    expect(admisesParEmplacement(profil, SPIDER_MAN, { ...fictive, cartes: marquees })).toEqual(
      SPIDER_MAN_MARQUE,
    );
    const variantes = (carte: Card) =>
      ['scene', 'web-slinger', 'panel'].includes(familleDe.get(carte.id)?.nom ?? '');
    const principale = (rarity: Rarity) => (carte: Card) =>
      PRINCIPALES.includes(familleDe.get(carte.id)?.nom ?? '') && carte.rarity === rarity;
    const variantesDe = (rarity: Rarity) => (carte: Card) =>
      variantes(carte) && carte.rarity === rarity;
    expect(emptyOptions(profil, marquees)).toEqual([]);
    // Rare ou mythique : « 53 rares (83.7%) and 15 mythic rares (11.7%) from the main set » ;
    // rares des variantes 1,2 + 2,1 + 1 %, mythiques « less than 1% ».
    attendre(part(profil, marquees, 'Rare ou mythique', principale('rare')), 83.7);
    attendre(part(profil, marquees, 'Rare ou mythique', principale('mythic')), 11.7);
    attendre(part(profil, marquees, 'Rare ou mythique', variantesDe('rare')), 4.3);
    attendre(part(profil, marquees, 'Rare ou mythique', variantesDe('mythic')), 0.3);
    attendre(part(profil, marquees, 'Rare ou mythique', variantes), 4.6);
    // Joker : « 60 commons (70.8%), 55 uncommons (4.1%), 53 rares (20.9%), and 15 mythic rares
    // (2.9%) » ; carte brillante : « 60 commons (65.8%), 55 uncommons (24.1%), 53 rares (7.8%),
    // and 15 mythic rares (1.1%) ». Les variantes reçoivent le reste à 100 %.
    const publies = {
      Joker: { common: 70.8, uncommon: 4.1, rare: 20.9, mythic: 2.9, variantes: 1.3 },
      'Carte brillante': { common: 65.8, uncommon: 24.1, rare: 7.8, mythic: 1.1, variantes: 1.2 },
    };
    for (const [emplacement, publie] of Object.entries(publies)) {
      for (const rarity of RARETES) {
        attendre(part(profil, marquees, emplacement, principale(rarity)), publie[rarity]);
      }
      attendre(part(profil, marquees, emplacement, variantes), publie.variantes);
    }
    for (const emplacement of ['Peu communes', 'Joker', 'Rare ou mythique', 'Carte brillante']) {
      expect(
        part(profil, marquees, emplacement, (c) => familleDe.get(c.id)?.reservee === true),
      ).toBe(0);
    }
  });
});
