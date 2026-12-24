import type { CardBack } from '../../../domain/boosters/card-back';
import type { LegendGroup, RevealRarity } from '../../../domain/boosters/reveal-rarity';
import { displayName, type Card, type CardImages, type Rarity } from '../../../domain/cards/card';
import { shownImages } from '../../../domain/cards/card-faces';

/*
 * Une carte d'un booster ouvert, telle que la révélation et le résumé la montrent : son dos
 * (face cachée), sa carte (images entières, jamais retouchées), brillante ou non, et sa rareté.
 */

export interface RevealCard {
  /** Clé stable : la place de la carte dans l'ordre de révélation, et son identifiant. */
  key: string;
  cardId: string;
  /** La carte ; absente si ses données ne sont pas chargées. */
  card: Card | undefined;
  foil: boolean;
  back: CardBack;
  rarity: RevealRarity;
}

/**
 * Les images de chaque face visible d'une carte : une seule pour une carte ordinaire (une carte
 * partagée ou à aventure a ses deux moitiés sur la même image), deux pour une carte recto verso.
 * La règle est celle du domaine (`shownImages`), la même que dans la fiche d'une carte : une
 * carte d'art, si elle arrivait un jour dans un booster, n'aurait pas d'« autre face » (sauf
 * vrai verso imprimé).
 */
export function cardSides(card: Card | undefined): CardImages[] {
  return card ? shownImages(card) : [];
}

/** Le libellé de rareté d'une carte révélée (« Rare », « Brillante », « Mythique brillante »). */
export function rarityLabel(rarity: Rarity | undefined, reveal: RevealRarity): string {
  const base = RARITY_NAMES[rarity ?? 'common'];
  if (!reveal.foil) return base;
  return reveal.tier === 'commune' || reveal.tier === 'peu-commune'
    ? 'Brillante'
    : `${base} brillante`;
}

/** Le nom d'une carte révélée ; « Carte inconnue » si ses données ne sont pas chargées. */
export function revealName(item: RevealCard): string {
  return item.card ? displayName(item.card) : 'Carte inconnue';
}

/**
 * Ce que la zone d'annonce lit quand une carte est retournée : sa place dans le booster, sa
 * rareté et son nom (« Carte 5 sur 14. Peu commune : Nom. »).
 */
export function revealAnnouncement(item: RevealCard, position: number, total: number): string {
  const label = rarityLabel(item.card?.rarity, item.rarity);
  return `Carte ${String(position)} sur ${String(total)}. ${label} : ${revealName(item)}.`;
}

/**
 * Ce que dit « Tout dévoiler » aux lecteurs d'écran, devant la pile comme pendant la
 * révélation : son libellé, puis ce qu'il fait.
 */
export function revealAllName(count: number): string {
  return `Tout dévoiler : voir les ${String(count)} cartes du booster d’un coup`;
}

/** Les cartes encore face cachée : « 9 cartes restantes », « 1 carte restante ». */
export function remainingLabel(count: number): string {
  return count > 1 ? `${String(count)} cartes restantes` : `${String(count)} carte restante`;
}

/**
 * Les raretés dans l'écran d'ouverture : celles des emplacements des boosters (« Peu
 * communes »), comme sur les maquettes validées.
 */
const RARITY_NAMES: Readonly<Record<Rarity, string>> = {
  common: 'Commune',
  uncommon: 'Peu commune',
  rare: 'Rare',
  mythic: 'Mythique',
  special: 'Spéciale',
  bonus: 'Bonus',
};

/** Un groupe de la légende, au singulier ou au pluriel : « 1 mythique », « 9 communes ». */
export function legendLabel(group: LegendGroup, count: number): string {
  const [one, many] = LEGEND_NAMES[group];
  return `${String(count)} ${count > 1 ? many : one}`;
}

const LEGEND_NAMES: Readonly<Record<LegendGroup, readonly [string, string]>> = {
  mythique: ['mythique', 'mythiques'],
  rare: ['rare', 'rares'],
  brillante: ['brillante', 'brillantes'],
  'peu-commune': ['peu commune', 'peu communes'],
  commune: ['commune', 'communes'],
};
