import type { CardType, ColorFilter } from '../domain/cards/card-filters';
import type { Rarity } from '../domain/cards/card';
import type { PoolColorGroup } from '../domain/collection/pool';

/** Libellés français de l'interface. */

export const COLOR_LABELS: Record<ColorFilter, string> = {
  W: 'Blanc',
  U: 'Bleu',
  B: 'Noir',
  R: 'Rouge',
  G: 'Vert',
  colorless: 'Incolore',
  multicolor: 'Multicolore',
};

/** Groupes d'un lot : les couleurs, plus les jetons (cartes annexes, hors deck). */
export const POOL_GROUP_LABELS: Record<PoolColorGroup, string> = {
  ...COLOR_LABELS,
  token: 'Jetons',
};

export const RARITY_LABELS: Record<Rarity, string> = {
  common: 'Commune',
  uncommon: 'Inhabituelle',
  rare: 'Rare',
  mythic: 'Mythique',
  special: 'Spéciale',
  bonus: 'Bonus',
};

export const TYPE_LABELS: Record<CardType, string> = {
  Creature: 'Créature',
  Instant: 'Éphémère',
  Sorcery: 'Rituel',
  Enchantment: 'Enchantement',
  Artifact: 'Artefact',
  Planeswalker: 'Planeswalker',
  Battle: 'Bataille',
  Land: 'Terrain',
};

/**
 * Le complément d'un nom de joueur : « de Moi », « d’Adversaire » (élision devant une voyelle).
 * Un nom vide devient « de ce joueur ».
 */
export function ofPlayer(name: string): string {
  return ofName(name, 'ce joueur');
}

/**
 * Le complément d'un nom : « de Brumes de Test », « d’Aetherdrift », « d’Anna Steinbauer »
 * (élision devant une voyelle). Un nom vide prend `fallback`.
 */
export function ofName(name: string, fallback: string): string {
  const trimmed = name.trim();
  if (trimmed === '') return `de ${fallback}`;
  return /^[aeiouàâäéèêëîïôöùûü]/iu.test(trimmed) ? `d’${trimmed}` : `de ${trimmed}`;
}

/** Le type affiché pour une carte d'art, à la place du « Card » que Scryfall lui donne. */
export const ART_CARD_TYPE = 'Carte d’art';
