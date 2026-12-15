/**
 * Évaluation d'une carte seule pour le format limité : une note de 0 à 5, ses rôles dans un
 * deck et les raisons en français. Calcul maison, à partir du type, du coût, de la force et de
 * l'endurance, des mots-clés et du texte Oracle. Ce n'est qu'un indice : la note dans un deck
 * précis dépend aussi des synergies et de la courbe (voir synergy.ts et deck-score à venir).
 */
import { COLORS, type Card, type Color } from '../cards/card';
import { parseManaCost } from '../cards/mana-symbols';
import { NO_COLORS, type ColorCounts } from '../deck/mana-base';
import {
  BASE_SCORE,
  CARD_ADVANTAGE,
  COMBAT_KEYWORDS,
  CONDITIONAL_COUNTER,
  EXPENSIVE_CMC,
  HARD_REMOVAL,
  MANA,
  POOR_BODY_RATIO,
  RARITY_BONUS,
  SOFT_REMOVAL,
  TOKENS,
  TRICK,
  UNBLOCKABLE,
  WEIGHTS,
  bodyBenchmark,
} from './evaluation-rules';

export type Role =
  | 'removal'
  | 'evasion'
  | 'card-advantage'
  | 'tokens'
  | 'mana'
  | 'trick'
  | 'combat'
  | 'efficient-body'
  | 'weak';

/** Libellé français de chaque rôle, pour l'affichage. */
export const ROLE_LABELS: Record<Role, string> = {
  removal: 'Retrait',
  evasion: 'Évasion',
  'card-advantage': 'Avantage de cartes',
  tokens: 'Jetons',
  mana: 'Mana',
  trick: 'Tour de combat',
  combat: 'Combat',
  'efficient-body': 'Corps efficace',
  weak: 'Faible en limité',
};

export type CardKind = 'creature' | 'spell' | 'land';

export interface CardEvaluation {
  cardId: string;
  /** Note de 0 à 5, arrondie au demi-point. */
  score: number;
  roles: Role[];
  reasons: string[];
  kind: CardKind;
  cmc: number;
  /** Symboles de couleur du coût (un symbole hybride compte pour moitié dans chaque couleur). */
  pips: ColorCounts;
  /** Couleurs nécessaires pour lancer la carte. */
  colors: Color[];
  /** Pour un terrain : couleurs de mana qu'il produit. */
  produces: Color[];
  isBasicLand: boolean;
}

/** Texte Oracle de la carte et de ses faces, en minuscules, le nom remplacé par « ~ ». */
export function rulesText(card: Card): string {
  const parts = [card.oracleText, ...(card.faces ?? []).map((f) => f.oracleText)];
  const names = [card.name, ...(card.faces ?? []).map((f) => f.name)];
  let text = parts.filter((p) => p !== undefined).join('\n');
  for (const name of names) text = text.split(name).join('~');
  return text.toLowerCase();
}

/** Coût de mana de la carte, ou de sa première face. */
function manaCostOf(card: Card): string {
  return card.manaCost ?? card.faces?.[0]?.manaCost ?? '';
}

/** Compte les symboles de couleur d'un coût : « {1}{B}{B} » donne 2 en noir. */
export function countPips(cost: string): ColorCounts {
  const pips: ColorCounts = { ...NO_COLORS };
  for (const symbol of parseManaCost(cost)) {
    const colors = COLORS.filter((c) => symbol.split('/').includes(c));
    for (const c of colors) pips[c] += 1 / colors.length;
  }
  return pips;
}

function kindOf(card: Card): CardKind {
  const type = card.faces?.[0]?.typeLine ?? card.typeLine;
  if (/\bLand\b/.test(type)) return 'land';
  if (/\bCreature\b/.test(type)) return 'creature';
  return 'spell';
}

const matchesAny = (text: string, patterns: readonly RegExp[]) =>
  patterns.some((p) => p.test(text));

function statOf(value: string | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Couleurs produites par un terrain (« Add {W} or {U} »). */
function producedColors(card: Card, text: string): Color[] {
  const fromText = COLORS.filter((c) => text.includes(`{${c.toLowerCase()}}`));
  if (fromText.length > 0) return fromText;
  const basicTypes: Record<string, Color> = {
    Plains: 'W',
    Island: 'U',
    Swamp: 'B',
    Mountain: 'R',
    Forest: 'G',
  };
  return Object.entries(basicTypes)
    .filter(([type]) => card.typeLine.includes(type))
    .map(([, color]) => color);
}

/** Arrondi au demi-point, borné entre 0 et 5. */
export function roundScore(value: number): number {
  return Math.min(5, Math.max(0, Math.round(value * 2) / 2));
}

function evaluateLand(card: Card, text: string): CardEvaluation {
  const produces = producedColors(card, text);
  const isBasicLand = card.typeLine.includes('Basic');
  const roles: Role[] = [];
  const reasons: string[] = [];
  let score = 0;
  if (!isBasicLand && produces.length >= 2) {
    roles.push('mana');
    reasons.push('Terrain qui produit plusieurs couleurs : aide à jouer deux couleurs ou plus.');
    score = 2;
  }
  return {
    cardId: card.id,
    score,
    roles,
    reasons,
    kind: 'land',
    cmc: 0,
    pips: { ...NO_COLORS },
    colors: [],
    produces,
    isBasicLand,
  };
}

/** Évalue une carte seule. */
export function evaluateCard(card: Card): CardEvaluation {
  const text = rulesText(card);
  const kind = kindOf(card);
  if (kind === 'land') return evaluateLand(card, text);

  const roles = new Set<Role>();
  const reasons: string[] = [];
  const keywords = new Set(card.keywords);
  const isInstant = /\bInstant\b/.test(card.typeLine);
  let score = BASE_SCORE;
  const add = (role: Role | undefined, weight: number, reason: string) => {
    if (role !== undefined) roles.add(role);
    score += weight;
    reasons.push(reason);
  };

  // Retrait : la qualité la plus recherchée en limité.
  if (matchesAny(text, HARD_REMOVAL)) {
    add('removal', WEIGHTS.hardRemoval, 'Retire une créature adverse sans condition.');
  } else if (matchesAny(text, SOFT_REMOVAL)) {
    add('removal', WEIGHTS.softRemoval, 'Peut retirer ou neutraliser une créature adverse.');
  }

  // Évasion.
  if (keywords.has('Flying')) {
    add('evasion', WEIGHTS.flying, 'Vol : difficile à bloquer, elle frappe souvent.');
  }
  if (matchesAny(text, UNBLOCKABLE)) {
    add('evasion', WEIGHTS.unblockable, 'Difficile ou impossible à bloquer.');
  }
  if (keywords.has('Menace') || keywords.has('Trample')) {
    add(
      'evasion',
      WEIGHTS.menaceOrTrample,
      keywords.has('Menace')
        ? 'Menace : il faut deux bloqueurs pour l’arrêter.'
        : 'Piétinement : ses blessures passent en partie à travers les bloqueurs.',
    );
  }

  // Avantage de cartes et jetons.
  if (matchesAny(text, CARD_ADVANTAGE)) {
    add('card-advantage', WEIGHTS.cardAdvantage, 'Fait piocher ou trier des cartes.');
  }
  if (matchesAny(text, TOKENS)) {
    add('tokens', WEIGHTS.tokens, 'Crée des jetons : plusieurs corps pour une carte.');
  }
  if (matchesAny(text, MANA)) {
    add('mana', WEIGHTS.mana, 'Aide à produire du mana ou à trouver ses terrains.');
  }
  if (isInstant && matchesAny(text, TRICK) && !roles.has('removal')) {
    add('trick', WEIGHTS.trick, 'Éphémère qui peut retourner un combat.');
  }

  // Capacités de combat, plafonnées.
  const combat = COMBAT_KEYWORDS.filter((k) => keywords.has(k));
  if (combat.length > 0) {
    add(
      'combat',
      Math.min(WEIGHTS.combatKeywordCap, combat.length * WEIGHTS.combatKeyword),
      `Capacités utiles au combat : ${combat.join(', ')}.`,
    );
  }

  // Le corps d'une créature, comparé à son coût.
  if (kind === 'creature') {
    // Carte recto verso : la force et l'endurance ne sont que sur les faces ; on lit le recto.
    const front = card.faces?.[0];
    const power = statOf(card.power ?? front?.power);
    const toughness = statOf(card.toughness ?? front?.toughness);
    const ratio = (power + toughness) / bodyBenchmark(card.cmc);
    const body = `${power}/${toughness} pour ${card.cmc}`;
    if (ratio >= 1) {
      add('efficient-body', WEIGHTS.efficientBody, `Corps efficace pour son coût (${body}).`);
    } else if (ratio < POOR_BODY_RATIO && roles.size === 0) {
      add('weak', WEIGHTS.poorBody, `Corps faible pour son coût (${body}).`);
    }
    if (keywords.has('Defender') && power === 0) {
      add('weak', WEIGHTS.defender, 'Défenseur : ne peut pas attaquer.');
    }
  }

  // Ce qui pèse en limité.
  if (card.cmc >= EXPENSIVE_CMC && !roles.has('removal') && !roles.has('card-advantage')) {
    add('weak', WEIGHTS.tooExpensive, `Très chère (${card.cmc} mana) : souvent trop lente.`);
  }
  if (matchesAny(text, CONDITIONAL_COUNTER)) {
    add('weak', WEIGHTS.conditionalCounter, 'Contresort conditionnel : peu fiable en limité.');
  }

  const rarityBonus = RARITY_BONUS[card.rarity] ?? 0;
  score += rarityBonus;

  const pips = countPips(manaCostOf(card));
  return {
    cardId: card.id,
    score: roundScore(score),
    roles: [...roles],
    reasons,
    kind,
    cmc: card.cmc,
    pips,
    colors: COLORS.filter((c) => pips[c] > 0),
    produces: [],
    isBasicLand: false,
  };
}
