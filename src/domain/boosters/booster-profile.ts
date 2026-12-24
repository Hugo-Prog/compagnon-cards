import type { Rarity } from '../cards/card';

/**
 * Profil d'ouverture d'un booster pour une extension : la liste de ses emplacements et, pour
 * chacun, ce qui peut y sortir avec quel poids. Un profil par extension, dans
 * `booster-profiles/<code>.json`, sourcé par la fiche officielle de composition quand elle
 * existe ; les taux non publiés en font une « simulation approximative ».
 */
export interface BoosterProfile {
  /** Code de l'extension, en minuscules. */
  set: string;
  /** Version du format du fichier. */
  version: 1;
  /** Adresse de la source des taux (fiche officielle de composition, article…). */
  source: string;
  /**
   * Ce que le profil approche, dit honnêtement : taux non publiés estimés, regroupements de
   * variantes tirées au même taux, cartes que les attributs ne distinguent pas.
   */
  notes?: string;
  slots: BoosterSlot[];
}

/** Un emplacement du booster (« Communes », « Rare ou mythique »…), répété `count` fois. */
export interface BoosterSlot {
  label: string;
  count: number;
  /** Ce qui peut sortir, au prorata des poids. */
  options: SlotOption[];
}

/**
 * Une possibilité d'un emplacement : une carte tirée au hasard parmi celles qui remplissent
 * toutes les conditions données. Les variantes d'impression se décrivent d'abord par leurs
 * attributs (`printing`, `border`, `frameEffect`, `fullArt`) : l'appli fait elle-même le lien
 * avec les cartes chargées. Une plage de numéros (`collectorNumbers`) s'y ajoute là où aucun
 * attribut gardé par l'appli ne distingue deux impressions.
 */
export interface SlotOption {
  /** Poids relatif, strictement positif. */
  weight: number;
  /** Raretés admises ; toutes si absent. */
  rarity?: Rarity[];
  /** Carte brillante (foil). */
  foil?: boolean;
  /** Sorte de carte admise ; toutes si absent. */
  filter?: SlotFilter;
  /**
   * Extension d'où vient la carte, si ce n'est pas celle du profil : feuille bonus
   * (« Marvel Universe » dans les boosters Spider-Man), cartes invitées… Ses cartes doivent
   * être chargées avec celles de l'extension du profil.
   */
  set?: string;
  /**
   * Impression : `main` pour l'impression principale de chaque carte dans son extension (la
   * carte de base, même si elle est sans bordure), `variant` pour ses autres impressions
   * (cadre particulier avec ou sans bordure, illustration étendue…). L'appli le calcule à partir
   * des cartes chargées : l'impression principale est celle qui a le plus petit numéro de
   * collection (voir `printing.ts`) ; un terrain de base est toujours principal.
   * Les deux si absent.
   */
  printing?: SlotPrinting;
  /**
   * Bordure de la carte : `borderless` pour les cartes sans bordure (variantes « scene »,
   * « panel »…), `bordered` pour toutes les autres, cartes dont la bordure n'est pas connue
   * comprises. Les deux si absent.
   */
  border?: SlotBorder;
  /**
   * Effet de cadre que la carte doit porter, tel que Scryfall le nomme sur la fiche anglaise :
   * `showcase` (cadre propre à l'extension : « Dragon hoard », « LCARS »…), `inverted` (cartes
   * « scene », « book cover »…), `extendedart` (illustration étendue)… Il sépare deux familles
   * de variantes de même bordure, et écarte celles qui n'ont pas l'effet demandé. Une carte dont
   * les effets ne sont pas connus (gardée avant la v0.4) n'en porte aucun. Tous les cadres si
   * absent.
   */
  frameEffect?: string;
  /**
   * Illustration intégrale (terrains de base « full art »…) : `true` pour ces cartes seules,
   * `false` pour les autres (une carte dont l'attribut n'est pas connu compte comme `false`).
   * Les deux si absent.
   */
  fullArt?: boolean;
  /**
   * Plage de numéros de collection admis (bornes comprises), en plus des autres conditions.
   * Elle sert quand aucun attribut gardé par l'appli ne distingue les impressions : la carte ne
   * garde ni ses finitions ni ses marques de promotion, si bien qu'un double « surge foil »
   * réservé aux Collector Boosters, des terrains de base d'un autre produit ou la part d'une
   * feuille bonus sortie avec une autre extension ont les attributs d'une impression des Play
   * Boosters. Chaque plage a sa source dans les `notes` du profil.
   * Le profil fait autorité sur ses plages : une possibilité qui en a une prend les cartes de sa
   * plage que Scryfall les marque « dans les boosters » ou non (voir `optionCandidates`). C'est
   * ce qui fait sortir des variantes des Play Boosters que Scryfall ne marque pas.
   */
  collectorNumbers?: { from: number; to: number };
}

/** Sortes de cartes qu'un emplacement peut viser. */
export type SlotFilter = 'basic-land' | 'nonbasic-land' | 'land' | 'nonland';

export const SLOT_FILTERS: readonly SlotFilter[] = [
  'basic-land',
  'nonbasic-land',
  'land',
  'nonland',
];

/** Impressions qu'une possibilité peut viser. */
export type SlotPrinting = 'main' | 'variant';

export const SLOT_PRINTINGS: readonly SlotPrinting[] = ['main', 'variant'];

/** Bordures qu'une possibilité peut viser. */
export type SlotBorder = 'borderless' | 'bordered';

export const SLOT_BORDERS: readonly SlotBorder[] = ['borderless', 'bordered'];

/** Nombre de cartes d'un booster ouvert selon ce profil, si chaque emplacement est rempli. */
export function boosterSize(profile: Pick<BoosterProfile, 'slots'>): number {
  return profile.slots.reduce((sum, slot) => sum + slot.count, 0);
}
