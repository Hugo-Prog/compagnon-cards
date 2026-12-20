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
 * toutes les conditions données.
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
   * Plage de numéros de collection admis (bornes comprises). Elle écarte les variantes
   * d'impression (sans bordure, vitrine…) numérotées après les cartes de base, ou retient la
   * part d'une feuille partagée entre plusieurs extensions.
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

/** Nombre de cartes d'un booster ouvert selon ce profil, si chaque emplacement est rempli. */
export function boosterSize(profile: Pick<BoosterProfile, 'slots'>): number {
  return profile.slots.reduce((sum, slot) => sum + slot.count, 0);
}
