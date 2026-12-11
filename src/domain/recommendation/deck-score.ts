/**
 * Score d'un deck de limité : la somme des notes de ses cartes et de leurs synergies, moins
 * des pénalités quand il s'écarte des repères de construction du cahier des charges
 * (courbe, 15 à 17 créatures, mana fiable). Le score sert à comparer des decks entre eux ;
 * sa valeur seule n'a pas de sens.
 */
import { COLORS, type Card, type Color } from '../cards/card';
import {
  DEFAULT_LAND_COUNT,
  NO_COLORS,
  splitBasicLands,
  type ColorCounts,
} from '../deck/mana-base';
import type { CardEvaluation } from './card-evaluation';
import { atLeast, castOnCurve, cardsSeenByTurn, type ManaProfile } from './probability';
import { synergiesIn, type Synergy, type SynergyIndex } from './synergy';

/** Un exemplaire de carte de la réserve, avec son évaluation. */
export interface Entry {
  /** Numéro unique de l'exemplaire (deux exemplaires d'une carte ont deux numéros). */
  uid: number;
  card: Card;
  evaluation: CardEvaluation;
}

export const DECK_RULES = {
  deckSize: 40,
  lands: DEFAULT_LAND_COUNT,
  spells: 23,
  minCreatures: 14,
  maxCreatures: 18,
  /** Pénalité par créature manquante sous le minimum, ou en trop au-dessus du maximum. */
  missingCreature: 0.8,
  extraCreature: 0.3,
  /** Au moins 4 cartes à 2 manas pour jouer tôt. */
  minTwoDrops: 4,
  missingTwoDrop: 0.6,
  /** Au plus 5 cartes à 5 manas ou plus, dont 2 à 6 ou plus. */
  maxFivePlus: 5,
  maxSixPlus: 2,
  extraExpensive: 0.8,
  /** Coût moyen au-delà duquel la courbe est jugée haute. */
  maxAverageCmc: 3.3,
  highAverage: 3,
  /**
   * Poids des chances perdues de lancer une carte à temps à cause des couleurs. On regarde au
   * tour égal au coût, et au tour 3 au plus tôt : une carte à 1 mana se joue souvent plus tard.
   */
  manaWeight: 2,
  /**
   * Une très bonne carte pèse plus que sa note : chaque point au-dessus de 3 compte double.
   * Un retrait sans condition vaut bien plus, en partie, que deux créatures moyennes.
   */
  premiumFrom: 3,
  premiumBonus: 1,
  manaCheckTurn: 3,
  /** Pénalité par carte manquante quand la réserve ne remplit pas 23 places. */
  missingSpell: 3,
  /** Pénalité par carte d'une couleur légère. */
  splashCard: 0.3,
  /** Une carte de la couleur légère se joue plus tard : on mesure son mana 2 tours après son coût. */
  splashDelay: 2,
  /** Sources minimales pour une couleur légère. */
  minSplashSources: 3,
  /** Terrains non de base retenus au plus dans un deck. */
  maxNonbasicLands: 3,
} as const;

/** Terrains du deck : terrains de base à ajouter et terrains spéciaux tirés de la réserve. */
export interface ManaPlan {
  basics: ColorCounts;
  nonbasics: Entry[];
  /** Nombre de terrains qui produisent chaque couleur. */
  sources: ColorCounts;
  lands: number;
}

/** Symboles de couleur cumulés des sorts. */
export function totalPips(spells: readonly Entry[]): ColorCounts {
  const pips: ColorCounts = { ...NO_COLORS };
  for (const e of spells) for (const c of COLORS) pips[c] += e.evaluation.pips[c];
  return pips;
}

/**
 * Choisit les terrains : les terrains spéciaux de la réserve utiles aux couleurs du deck, puis
 * les terrains de base au prorata des symboles. Une couleur légère (`splash`) reçoit au moins
 * 3 sources, prises sur la couleur principale la mieux pourvue.
 */
export function planMana(
  spells: readonly Entry[],
  landPool: readonly Entry[],
  splash?: Color,
  extraSources: Partial<ColorCounts> = {},
): ManaPlan {
  const pips = totalPips(spells);
  const colors = COLORS.filter((c) => pips[c] > 0);
  const nonbasics = landPool
    .filter((l) => l.evaluation.produces.some((c) => colors.includes(c)))
    .sort((a, b) => b.evaluation.produces.length - a.evaluation.produces.length)
    .slice(0, DECK_RULES.maxNonbasicLands);
  const basics = splitBasicLands(pips, DECK_RULES.lands - nonbasics.length);
  const sources: ColorCounts = { ...basics };
  for (const l of nonbasics) for (const c of l.evaluation.produces) sources[c] += 1;
  if (splash !== undefined) {
    while (sources[splash] + (extraSources[splash] ?? 0) < DECK_RULES.minSplashSources) {
      const donor = COLORS.filter((c) => c !== splash).sort((a, b) => basics[b] - basics[a])[0];
      if (donor === undefined || basics[donor] <= 1) break;
      basics[donor] -= 1;
      sources[donor] -= 1;
      basics[splash] += 1;
      sources[splash] += 1;
    }
  }
  return { basics, nonbasics, sources, lands: DECK_RULES.lands };
}

export interface DeckScore {
  total: number;
  /** Somme des notes des cartes. */
  quality: number;
  /** Somme des bonus de synergie. */
  synergy: number;
  /** Pénalités (valeurs positives retranchées du total). */
  curve: number;
  creatures: number;
  mana: number;
  missing: number;
  splash: number;
  synergies: Synergy[];
}

/** Répartition des sorts par coût : indices 0 à 6, le dernier regroupe 6 et plus. */
export function curveOf(spells: readonly Entry[]): number[] {
  const curve = [0, 0, 0, 0, 0, 0, 0];
  for (const e of spells) {
    const i = Math.min(6, Math.max(0, Math.round(e.evaluation.cmc)));
    curve[i] = (curve[i] ?? 0) + 1;
  }
  return curve;
}

export function averageCmc(spells: readonly Entry[]): number {
  if (spells.length === 0) return 0;
  return spells.reduce((sum, e) => sum + e.evaluation.cmc, 0) / spells.length;
}

export const countCreatures = (spells: readonly Entry[]) =>
  spells.filter((e) => e.evaluation.kind === 'creature').length;

/** Pénalité de courbe : trop peu de cartes à 2, trop de cartes chères, moyenne trop haute. */
function curvePenalty(spells: readonly Entry[]): number {
  const r = DECK_RULES;
  const curve = curveOf(spells);
  const at = (i: number) => curve[i] ?? 0;
  const fivePlus = at(5) + at(6);
  let penalty = Math.max(0, r.minTwoDrops - at(2)) * r.missingTwoDrop;
  penalty += Math.max(0, fivePlus - r.maxFivePlus) * r.extraExpensive;
  penalty += Math.max(0, at(6) - r.maxSixPlus) * r.extraExpensive;
  penalty += Math.max(0, averageCmc(spells) - r.maxAverageCmc) * r.highAverage;
  return penalty;
}

function creaturePenalty(spells: readonly Entry[]): number {
  const r = DECK_RULES;
  const n = countCreatures(spells);
  return (
    Math.max(0, r.minCreatures - n) * r.missingCreature +
    Math.max(0, n - r.maxCreatures) * r.extraCreature
  );
}

/** Valeur d'une carte dans le score du deck : sa note, plus un bonus au-dessus de 3. */
export function cardValue(score: number): number {
  return score + Math.max(0, score - DECK_RULES.premiumFrom) * DECK_RULES.premiumBonus;
}

/** Calcule les scores de decks d'une même réserve, en gardant en mémoire les probabilités. */
export function createDeckScorer(index: SynergyIndex) {
  const cache = new Map<string, number>();
  const landsOnly = new Map<string, number>();

  /**
   * Part des parties où, les terrains étant là, c'est la couleur qui manque pour lancer la carte
   * à temps (0 = jamais). Relative, pour ne pas avantager les cartes chères, rarement lancées à
   * temps de toute façon.
   */
  const colorLoss = (profile: ManaProfile, pips: ColorCounts, cmc: number, delay: number) => {
    const need = Math.max(1, Math.ceil(cmc));
    const turn = Math.max(need, DECK_RULES.manaCheckTurn) + delay;
    const key = `${COLORS.map((c) => `${profile.sources[c] ?? 0}:${pips[c]}`).join(',')}|${need}|${turn}`;
    let p = cache.get(key);
    if (p === undefined) {
      p = castOnCurve(profile, pips, need, turn);
      cache.set(key, p);
    }
    let base = landsOnly.get(`${need}|${turn}`);
    if (base === undefined) {
      base = atLeast(DECK_RULES.deckSize, profile.lands, cardsSeenByTurn(turn), need);
      landsOnly.set(`${need}|${turn}`, base);
    }
    return base > 0 ? Math.max(0, 1 - p / base) : 0;
  };

  return (spells: readonly Entry[], mana: ManaPlan, splash?: Color): DeckScore => {
    const r = DECK_RULES;
    const quality = spells.reduce((sum, e) => sum + cardValue(e.evaluation.score), 0);
    const ids = spells.map((e) => e.card.id);
    const synergies = synergiesIn(index, ids);
    const synergy = synergies.reduce(
      (sum, s) => sum + s.bonus * ids.filter((id) => id === s.cardId).length,
      0,
    );
    const profile: ManaProfile = { deckSize: r.deckSize, lands: mana.lands, sources: mana.sources };
    const manaPenalty =
      r.manaWeight *
      spells.reduce((sum, e) => {
        const late = splash !== undefined && e.evaluation.colors.includes(splash);
        return (
          sum + colorLoss(profile, e.evaluation.pips, e.evaluation.cmc, late ? r.splashDelay : 0)
        );
      }, 0);
    const curve = curvePenalty(spells);
    const creatures = creaturePenalty(spells);
    const missing = Math.max(0, r.spells - spells.length) * r.missingSpell;
    const splashCount =
      splash === undefined ? 0 : spells.filter((e) => e.evaluation.colors.includes(splash)).length;
    const splashPenalty = splashCount * r.splashCard;
    return {
      total: quality + synergy - curve - creatures - manaPenalty - missing - splashPenalty,
      quality,
      synergy,
      curve,
      creatures,
      mana: manaPenalty,
      missing,
      splash: splashPenalty,
      synergies,
    };
  };
}

export type DeckScorer = ReturnType<typeof createDeckScorer>;
