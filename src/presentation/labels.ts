import type { CardType, ColorFilter } from '../domain/cards/card-filters';
import type { Rarity } from '../domain/cards/card';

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
