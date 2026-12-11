/**
 * Règles lisibles de l'évaluation des cartes : motifs reconnus dans le texte Oracle (anglais)
 * et poids de chaque critère. Les modifier change la note sans toucher au calcul.
 * Les motifs s'appliquent à un texte en minuscules où le nom de la carte devient « ~ ».
 */
import type { Rarity } from '../cards/card';

/** Note de départ d'un sort, sur 5. */
export const BASE_SCORE = 2;

export const WEIGHTS = {
  /** Retrait sans condition (détruire ou exiler une créature). */
  hardRemoval: 1.6,
  /** Retrait par blessures, -N/-N, combat forcé ou aura qui neutralise. */
  softRemoval: 1.2,
  flying: 0.7,
  unblockable: 0.7,
  menaceOrTrample: 0.35,
  cardAdvantage: 0.6,
  tokens: 0.4,
  mana: 0.2,
  trick: 0.3,
  /** Par capacité de combat (initiative, contact mortel…), plafonné. */
  combatKeyword: 0.25,
  combatKeywordCap: 0.6,
  efficientBody: 0.5,
  poorBody: -0.5,
  defender: -0.7,
  tooExpensive: -0.7,
  conditionalCounter: -0.5,
} as const;

/** Petit indice de rareté : les cartes rares sont souvent plus fortes, sans que ce soit une règle. */
export const RARITY_BONUS: Partial<Record<Rarity, number>> = {
  uncommon: 0.2,
  rare: 0.5,
  mythic: 0.6,
};

/** Retrait sans condition. */
export const HARD_REMOVAL = [
  // « creature card » (cimetière) et « you control » (sa propre créature) ne retirent rien.
  /(destroy|exile) target (nonland permanent|permanent)(?! you control)/,
  /(destroy|exile) target [a-z ,-]*creature(?! cards?)(?! you control)/,
];

/** Retrait plus limité. */
export const SOFT_REMOVAL = [
  /deals? (\d+|x) damage to (any target|target creature|target [a-z ]*creature)/,
  /target creature [a-z ]*gets -\d+\/-\d+/,
  /target creature [a-z ]*gets -x\/-x/,
  /\bfights? (another )?target creature/,
  /enchanted creature can't (attack|block)/,
  /enchanted creature can't attack or block/,
  /return target (creature|nonland permanent) [a-z ]*to its owner's hand/,
  /target player sacrifices a creature|each opponent sacrifices a creature/,
];

export const CARD_ADVANTAGE = [
  /draws? (a|two|three|\d+|x) cards?/,
  /\binvestigate\b/,
  /\bsurveil \d/,
];

export const TOKENS = [/create (a|an|one|two|three|\d+|x) [a-z0-9/ ,-]*tokens?/];

export const MANA = [/add \{[wubrgc]\}/, /add one mana/, /search your library for a basic land/];

/** Sort éphémère qui renforce une créature : un « tour de combat ». */
export const TRICK = [/target creature [a-z ]*gets \+\d+\/\+\d+/, /target creature [a-z ]*gains /];

export const UNBLOCKABLE = [/~ can't be blocked/, /can't be blocked except/];

export const CONDITIONAL_COUNTER = [/counter target [a-z ]*spell unless/];

/** Capacités qui comptent au combat. Le vol, la menace et le piétinement sont traités à part. */
export const COMBAT_KEYWORDS = [
  'First strike',
  'Double strike',
  'Deathtouch',
  'Lifelink',
  'Vigilance',
  'Haste',
  'Reach',
  'Hexproof',
  'Indestructible',
  'Ward',
  'Flash',
] as const;

/** Une valeur de mana à partir de laquelle une carte est lente en limité, sauf effet fort. */
export const EXPENSIVE_CMC = 7;

/**
 * Corps efficace : force + endurance au moins égales à 2 × coût + 1 (par exemple 3/2 pour 2,
 * 4/4 pour 4). En dessous de 70 % de ce repère, le corps est jugé faible.
 */
export function bodyBenchmark(cmc: number): number {
  return 2 * Math.max(cmc, 1) + 1;
}
export const POOR_BODY_RATIO = 0.7;
