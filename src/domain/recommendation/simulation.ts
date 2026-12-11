/**
 * Simulation de débuts de partie, pilotée par une graine : on mélange le deck, on décide de
 * garder ou non la main (mulligan « London »), puis on joue un terrain par tour et on lance
 * ce que le mana permet. Les probabilités exactes répondent à une question à la fois ;
 * la simulation mesure l'ensemble (mulligans, manque ou excès de terrains, courbe).
 */
import type { Color } from '../cards/card';
import type { ColorCounts } from '../deck/mana-base';
import { seededRandom, shuffled, type Random } from './random';

/** Ce que la simulation a besoin de savoir d'une carte. */
export interface SimCard {
  kind: 'land' | 'creature' | 'spell';
  cmc: number;
  pips: ColorCounts;
  /** Couleurs produites, pour un terrain. */
  produces: readonly Color[];
}

export interface SimulationResult {
  games: number;
  /** Part des mains de 7 cartes gardées sans mulligan. */
  keepRate: number;
  /** Taille moyenne de la main gardée. */
  averageHandSize: number;
  /** Part des parties avec moins de 3 terrains en jeu au tour 4. */
  screwRate: number;
  /** Part des parties avec 8 terrains ou plus parmi les 12 premières cartes (tour 6). */
  floodRate: number;
  /** Part des parties où un sort à 2 est lancé au tour 2. */
  twoDropOnTurnTwo: number;
  /** Mana dépensé en moyenne sur les tours 1 à 4 (au plus 10). */
  manaSpentByTurnFour: number;
}

export const SIMULATION_RULES = {
  games: 1000,
  turns: 6,
  /** Main de 7 gardée si elle a entre 2 et 5 terrains. */
  minLandsToKeep: 2,
  maxLandsToKeep: 5,
  /** On ne descend jamais sous 5 cartes. */
  minHandSize: 5,
  screwLands: 3,
  screwTurn: 4,
  floodLands: 8,
  floodCards: 12,
} as const;

const isLand = (c: SimCard) => c.kind === 'land';

/** Garde-t-on cette main, sachant combien de cartes il faudra remettre sous la bibliothèque ? */
function keeps(hand: readonly SimCard[], toBottom: number): boolean {
  const kept = hand.length - toBottom;
  if (kept <= SIMULATION_RULES.minHandSize) return true;
  const lands = hand.filter(isLand).length;
  return lands >= SIMULATION_RULES.minLandsToKeep && lands <= SIMULATION_RULES.maxLandsToKeep;
}

/** Remet `count` cartes sous la bibliothèque : le surplus de terrains ou de sorts chers. */
function bottom(hand: SimCard[], count: number): { hand: SimCard[]; bottomed: SimCard[] } {
  const sorted = [...hand];
  const bottomed: SimCard[] = [];
  for (let i = 0; i < count; i++) {
    const lands = sorted.filter(isLand).length;
    const spells = sorted.length - lands;
    const pickLand = lands > 3 || (lands > 2 && spells <= 2);
    let index = -1;
    sorted.forEach((c, k) => {
      const candidate = isLand(c) === pickLand;
      const current = sorted[index];
      if (candidate && (current === undefined || c.cmc > current.cmc)) index = k;
    });
    if (index < 0) index = sorted.length - 1;
    bottomed.push(...sorted.splice(index, 1));
  }
  return { hand: sorted, bottomed };
}

/** Peut-on payer ce sort avec ces terrains ? (Une couleur par terrain, choisie au mieux.) */
export function canPay(spell: SimCard, lands: readonly SimCard[]): boolean {
  if (spell.cmc > lands.length) return false;
  const needs = (Object.entries(spell.pips) as [Color, number][])
    .filter(([, n]) => n > 0)
    .map(([color, n]) => ({ color, n: Math.ceil(n) }));
  const used = new Set<number>();
  // Les couleurs les moins disponibles d'abord, avec les terrains les moins polyvalents.
  needs.sort(
    (a, b) =>
      lands.filter((l) => l.produces.includes(a.color)).length -
      lands.filter((l) => l.produces.includes(b.color)).length,
  );
  for (const { color, n } of needs) {
    const candidates = lands
      .map((l, i) => ({ l, i }))
      .filter(({ l, i }) => !used.has(i) && l.produces.includes(color))
      .sort((a, b) => a.l.produces.length - b.l.produces.length);
    if (candidates.length < n) return false;
    for (const { i } of candidates.slice(0, n)) used.add(i);
  }
  return true;
}

interface GameOutcome {
  keptSeven: boolean;
  handSize: number;
  screw: boolean;
  flood: boolean;
  twoDrop: boolean;
  manaSpent: number;
}

function playGame(deck: readonly SimCard[], random: Random, onThePlay: boolean): GameOutcome {
  const rules = SIMULATION_RULES;
  const deal = () => {
    const library = shuffled(deck, random);
    return { library, hand: library.splice(0, 7) };
  };
  let mulligans = 0;
  let { library, hand } = deal();
  while (!keeps(hand, mulligans)) {
    mulligans += 1;
    ({ library, hand } = deal());
  }
  const kept = bottom(hand, mulligans);
  hand = kept.hand;
  library.push(...kept.bottomed);

  const battlefield: SimCard[] = [];
  let seen = 7;
  let landsSeen = hand.filter(isLand).length;
  let screw = false;
  let twoDrop = false;
  let manaSpent = 0;
  for (let turn = 1; turn <= rules.turns; turn++) {
    if (turn > 1 || !onThePlay) {
      const card = library.shift();
      if (card !== undefined) {
        hand.push(card);
        seen += 1;
        if (isLand(card)) landsSeen += 1;
      }
    }
    const land = hand.findIndex(isLand);
    if (land >= 0) battlefield.push(...hand.splice(land, 1));

    // Lance les sorts les plus chers d'abord, tant que le mana suffit.
    let available = [...battlefield];
    for (const spell of hand.filter((c) => !isLand(c)).sort((a, b) => b.cmc - a.cmc)) {
      if (spell.cmc <= available.length && canPay(spell, available)) {
        hand.splice(hand.indexOf(spell), 1);
        // Approximation : on engage les premiers terrains disponibles.
        available = available.slice(spell.cmc);
        if (turn <= 4) manaSpent += spell.cmc;
        if (turn === 2 && spell.cmc === 2) twoDrop = true;
      }
    }
    if (turn === rules.screwTurn && battlefield.length < rules.screwLands) screw = true;
    if (seen === rules.floodCards) break;
  }
  return {
    keptSeven: mulligans === 0,
    handSize: 7 - mulligans,
    screw,
    flood: landsSeen >= rules.floodLands,
    twoDrop,
    manaSpent,
  };
}

/** Joue `games` débuts de partie (en commençant) et en tire les mesures. */
export function simulate(
  deck: readonly SimCard[],
  seed: string,
  games: number = SIMULATION_RULES.games,
): SimulationResult {
  const random = seededRandom(seed);
  const totals = { kept: 0, hand: 0, screw: 0, flood: 0, two: 0, mana: 0 };
  for (let g = 0; g < games; g++) {
    const o = playGame(deck, random, true);
    totals.kept += o.keptSeven ? 1 : 0;
    totals.hand += o.handSize;
    totals.screw += o.screw ? 1 : 0;
    totals.flood += o.flood ? 1 : 0;
    totals.two += o.twoDrop ? 1 : 0;
    totals.mana += o.manaSpent;
  }
  const rate = (n: number) => (games === 0 ? 0 : n / games);
  return {
    games,
    keepRate: rate(totals.kept),
    averageHandSize: rate(totals.hand),
    screwRate: rate(totals.screw),
    floodRate: rate(totals.flood),
    twoDropOnTurnTwo: rate(totals.two),
    manaSpentByTurnFour: rate(totals.mana),
  };
}
