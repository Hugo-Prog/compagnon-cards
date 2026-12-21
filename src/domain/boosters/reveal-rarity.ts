import type { Rarity } from '../cards/card';

/*
 * La rareté d'une carte telle que la révélation la met en scène : l'effet qui l'entoure quand
 * elle se retourne (rien pour une commune, une onde argentée pour une peu commune, un éclair
 * doré pour une rare, orangé pour une mythique) et le liseré arc-en-ciel d'une carte brillante.
 * Les effets restent autour de la carte ou derrière elle : la carte elle-même n'est jamais
 * retouchée.
 */

/** Le palier d'effet d'une carte révélée. */
export type RevealTier = 'commune' | 'peu-commune' | 'rare' | 'mythique';

/** Les groupes de la légende du résumé, du plus rare au plus courant. */
export const LEGEND_GROUPS = ['mythique', 'rare', 'brillante', 'peu-commune', 'commune'] as const;
export type LegendGroup = (typeof LEGEND_GROUPS)[number];

export interface RevealRarity {
  /** Le palier d'effet (selon la rareté imprimée). */
  tier: RevealTier;
  /** Vrai pour une carte brillante : le liseré arc-en-ciel s'ajoute à l'effet du palier. */
  foil: boolean;
}

/** Palier de chaque rareté : une carte spéciale ou bonus est mise en scène comme une rare. */
const TIER_OF: Readonly<Record<Rarity, RevealTier>> = {
  common: 'commune',
  uncommon: 'peu-commune',
  rare: 'rare',
  special: 'rare',
  bonus: 'rare',
  mythic: 'mythique',
};

/** La mise en scène d'une carte ; une carte inconnue (pas encore chargée) passe en commune. */
export function revealRarity(rarity: Rarity | undefined, foil: boolean): RevealRarity {
  return { tier: TIER_OF[rarity ?? 'common'], foil };
}

/**
 * Le groupe d'une carte dans la légende : « brillante » pour toute carte brillante (comme
 * l'emplacement d'où elle sort), sinon son palier.
 */
export function legendGroup(rarity: RevealRarity): LegendGroup {
  return rarity.foil ? 'brillante' : rarity.tier;
}

/** Le nombre de cartes de chaque groupe de la légende, dans l'ordre, sans les groupes vides. */
export function rarityLegend(
  rarities: readonly RevealRarity[],
): { group: LegendGroup; count: number }[] {
  const counts = new Map<LegendGroup, number>();
  for (const r of rarities) counts.set(legendGroup(r), (counts.get(legendGroup(r)) ?? 0) + 1);
  return LEGEND_GROUPS.flatMap((group) => {
    const count = counts.get(group) ?? 0;
    return count > 0 ? [{ group, count }] : [];
  });
}
