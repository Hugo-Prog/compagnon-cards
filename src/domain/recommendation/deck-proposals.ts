/**
 * Les trois decks proposés à partir d'une réserve : une recherche par paire de couleurs (et une
 * couleur légère si elle vaut le coup), puis les trois meilleurs decks assez différents les uns
 * des autres, chacun avec un nom, ses raisons, la raison de chaque carte et pourquoi les
 * bonnes cartes écartées le sont. Suggestion indicative : l'appli le dit toujours.
 */
import { COLORS, displayName, isToken, type Card, type Color } from '../cards/card';
import type { PoolCard } from '../collection/pool';
import type { ColorCounts } from '../deck/mana-base';
import { ROLE_LABELS, evaluateCard } from './card-evaluation';
import {
  DECK_RULES,
  averageCmc,
  countCreatures,
  createDeckScorer,
  curveOf,
  planMana,
  type DeckScorer,
  type Entry,
} from './deck-score';
import { fixesColor, searchDeck, swapReason, trySplash, type SearchResult } from './deck-search';
import { allOf, cardsSeenByTurn } from './probability';
import { simulate, type SimCard, type SimulationResult } from './simulation';
import { buildSynergyIndex } from './synergy';

export type DeckStyle = 'aggro' | 'flyers' | 'control' | 'midrange';

/** Nom du style dans le nom du deck. */
export const STYLE_LABELS: Record<DeckStyle, string> = {
  aggro: 'agressif',
  flyers: 'volant',
  control: 'de contrôle',
  midrange: 'de milieu de partie',
};

/** Couleurs au masculin (nom du deck) et au féminin (« carte bleue »). */
export const COLOR_NAMES: Record<Color, { m: string; f: string }> = {
  W: { m: 'blanc', f: 'blanche' },
  U: { m: 'bleu', f: 'bleue' },
  B: { m: 'noir', f: 'noire' },
  R: { m: 'rouge', f: 'rouge' },
  G: { m: 'vert', f: 'verte' },
};

export interface ProposedCard {
  card: Card;
  qty: number;
  score: number;
  /** Raisons courtes : la première résume le rôle de la carte. */
  reasons: string[];
}

export interface LeftOutCard {
  card: Card;
  score: number;
  reason: string;
}

export interface DeckStats {
  creatures: number;
  removal: number;
  /** Nombre de sorts par coût, de 0 à 6 et plus. */
  curve: number[];
  averageCmc: number;
  /** Chances d'avoir les couleurs principales et 3 terrains au tour 3. */
  colorsByTurnThree: number;
  simulation: SimulationResult;
}

export interface DeckProposal {
  /** Identifiant stable : couleurs principales, puis couleur légère (« RG », « RG+b »). */
  id: string;
  name: string;
  style: DeckStyle;
  colors: Color[];
  splash?: Color | undefined;
  spells: ProposedCard[];
  basics: ColorCounts;
  nonbasicLands: ProposedCard[];
  /** Trois à cinq raisons pour le deck entier. */
  reasons: string[];
  /** Échanges faits depuis le deck de départ, avec leur raison. */
  adjustments: string[];
  leftOut: LeftOutCard[];
  stats: DeckStats;
  score: number;
}

export const PROPOSAL_RULES = {
  count: 3,
  /** Au plus 15 cartes en commun entre deux propositions. */
  maxSharedSpells: 15,
  /** Note à partir de laquelle une carte écartée mérite une explication. */
  strongCard: 3.5,
  maxLeftOut: 8,
  /** Un deck de moins de 18 sorts n'est proposé que s'il n'y a rien de mieux. */
  minSpells: 18,
  simulatedGames: 500,
} as const;

/** Exemplaires de la réserve, avec leur évaluation. */
export function toEntries(pool: readonly PoolCard[]): Entry[] {
  const entries: Entry[] = [];
  for (const { card, qty } of pool) {
    // Les jetons et autres cartes annexes ne se jouent pas dans un deck.
    if (isToken(card)) continue;
    const evaluation = evaluateCard(card);
    for (let k = 0; k < qty; k++) entries.push({ uid: entries.length, card, evaluation });
  }
  return entries;
}

/** Les 10 paires de couleurs. */
export const COLOR_PAIRS: Color[][] = COLORS.flatMap((a, i) =>
  COLORS.slice(i + 1).map((b) => [a, b]),
);

/** Au plus 2 cartes d'une couleur, un symbole chacune : c'est une couleur légère. */
export const LIGHT_COLOR_MAX_CARDS = 2;

/**
 * Couleur légère d'un ensemble de sorts : une couleur réduite à une ou deux cartes d'un seul
 * symbole, à côté d'au moins deux autres couleurs. Sinon, aucune.
 */
export function lightColorOf(spells: readonly Entry[]): Color | undefined {
  const count = (c: Color) => spells.filter((e) => e.evaluation.colors.includes(c)).length;
  const played = COLORS.filter((c) => count(c) > 0);
  if (played.length < 2) return undefined;
  const minor = [...played].sort((a, b) => count(a) - count(b))[0];
  const light =
    minor !== undefined &&
    count(minor) <= LIGHT_COLOR_MAX_CARDS &&
    spells.every((e) => e.evaluation.pips[minor] <= 1);
  return light ? minor : undefined;
}

/** Couleurs principales réellement jouées par les sorts, dans l'ordre W U B R G, et couleur légère. */
function playedColors(result: SearchResult): { colors: Color[]; splash: Color | undefined } {
  const splash = result.splash ?? lightColorOf(result.spells);
  const colors = COLORS.filter(
    (c) => c !== splash && result.spells.some((e) => e.evaluation.colors.includes(c)),
  );
  return { colors, splash };
}

function shared(a: readonly Entry[], b: readonly Entry[]): number {
  const left = b.map((e) => e.card.id);
  let n = 0;
  for (const e of a) {
    const i = left.indexOf(e.card.id);
    if (i >= 0) {
      n += 1;
      left.splice(i, 1);
    }
  }
  return n;
}

/** Style du deck, d'après sa courbe, ses créatures, ses volants et ses retraits. */
export function styleOf(spells: readonly Entry[]): DeckStyle {
  const creatures = countCreatures(spells);
  const flyers = spells.filter((e) => e.card.keywords.includes('Flying')).length;
  const removal = spells.filter((e) => e.evaluation.roles.includes('removal')).length;
  if (averageCmc(spells) <= 2.8 && creatures >= 15) return 'aggro';
  if (flyers >= 6) return 'flyers';
  if (removal >= 5 && creatures <= 14) return 'control';
  return 'midrange';
}

/** « Rouge-vert agressif », « Blanc-bleu volant, touche de noir ». */
export function deckName(colors: readonly Color[], style: DeckStyle, splash?: Color): string {
  const names = colors.map((c) => COLOR_NAMES[c].m);
  const base = names.length === 0 ? 'Incolore' : names.join('-');
  const label = base.charAt(0).toUpperCase() + base.slice(1);
  const touch = splash === undefined ? '' : `, touche de ${COLOR_NAMES[splash].m}`;
  return `${label} ${STYLE_LABELS[style]}${touch}`;
}

const percent = (p: number) => `${Math.round(p * 100)} %`;

/** « 1 carte », « 3 cartes » : accorde le nom avec le nombre. */
export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Regroupe les exemplaires d'une même carte. */
function group(entries: readonly Entry[]): { entry: Entry; qty: number }[] {
  const byId = new Map<string, { entry: Entry; qty: number }>();
  for (const e of entries) {
    const g = byId.get(e.card.id);
    if (g === undefined) byId.set(e.card.id, { entry: e, qty: 1 });
    else g.qty += 1;
  }
  return [...byId.values()];
}

function toSimCards(result: SearchResult): SimCard[] {
  const cards: SimCard[] = result.spells.map((e) => ({
    kind: e.evaluation.kind,
    cmc: e.evaluation.cmc,
    pips: e.evaluation.pips,
    produces: [],
  }));
  for (const l of result.mana.nonbasics) {
    cards.push({ kind: 'land', cmc: 0, pips: l.evaluation.pips, produces: l.evaluation.produces });
  }
  for (const c of COLORS) {
    for (let k = 0; k < result.mana.basics[c]; k++) {
      cards.push({ kind: 'land', cmc: 0, pips: { W: 0, U: 0, B: 0, R: 0, G: 0 }, produces: [c] });
    }
  }
  // Ordre canonique avant le mélange : le même deck donne les mêmes chiffres, que ses cartes
  // viennent de la recherche (proposition) ou de l'enregistrement (deck gardé).
  return cards.sort((a, b) => simKey(a).localeCompare(simKey(b)));
}

const simKey = (c: SimCard) =>
  [c.kind, String(c.cmc), ...COLORS.map((k) => String(c.pips[k])), c.produces.join('')].join('|');

/** Chances d'avoir chaque couleur principale et 3 terrains au tour 3 (terrains de base). */
function colorsByTurnThree(result: SearchResult, colors: readonly Color[]): number {
  const categories = colors.map((c) => ({ count: result.mana.sources[c], need: 1 }));
  const coloured = categories.reduce((sum, c) => sum + c.count, 0);
  categories.push({ count: Math.max(0, result.mana.lands - coloured), need: 0 });
  return allOf(DECK_RULES.deckSize, categories, cardsSeenByTurn(3), 3);
}

function deckReasons(result: SearchResult, colors: readonly Color[], stats: DeckStats): string[] {
  const spells = result.spells;
  const count = (f: (e: Entry) => boolean) => spells.filter(f).length;
  const flyers = count((e) => e.card.keywords.includes('Flying'));
  const evasive = count((e) => e.evaluation.roles.includes('evasion'));
  const draw = count((e) => e.evaluation.roles.includes('card-advantage'));
  const curve = stats.curve;
  const at = (i: number) => curve[i] ?? 0;
  const strongest = [...result.score.synergies].sort((a, b) => b.bonus - a.bonus)[0];

  const optional: string[] = [];
  if (stats.removal >= 3) {
    optional.push(`${stats.removal} cartes de retrait pour gérer les menaces adverses.`);
  }
  if (flyers >= 4) optional.push(`${flyers} créatures volantes, difficiles à bloquer.`);
  else if (evasive >= 4) optional.push(`${evasive} cartes difficiles à bloquer.`);
  if (strongest !== undefined && strongest.bonus > 0) {
    const name = spells.find((e) => e.card.id === strongest.cardId);
    if (name !== undefined) optional.push(`${displayName(name.card)} : ${strongest.reason}`);
  }
  if (draw >= 2) optional.push(`${draw} cartes qui font piocher : on manque moins de ressources.`);

  const curveReason =
    stats.averageCmc <= 2.8
      ? `Courbe basse : beaucoup de jeu dès le tour 2 (${percent(stats.simulation.twoDropOnTurnTwo)} des parties simulées lancent une carte à 2 manas au tour 2).`
      : `Courbe régulière : ${plural(at(2), 'carte')} à 2 manas, ${at(5) + at(6)} à 5 manas ou plus.`;
  const creatureReason =
    stats.creatures >= 15 && stats.creatures <= 17
      ? `${plural(stats.creatures, 'créature')}, dans le repère de 15 à 17.`
      : `${plural(stats.creatures, 'créature')} (le repère est de 15 à 17).`;
  const manaReason =
    colors.length >= 2
      ? `${percent(stats.colorsByTurnThree)} de chances d'avoir ses deux couleurs et 3 terrains au tour 3.`
      : `Une couleur principale : ${percent(stats.colorsByTurnThree)} de chances d'avoir sa couleur et 3 terrains au tour 3.`;
  const splash = result.splash;
  const splashReason =
    splash === undefined
      ? []
      : [
          `Touche de ${COLOR_NAMES[splash].m} pour ${spells
            .filter((e) => e.evaluation.colors.includes(splash))
            .map((e) => displayName(e.card))
            .join(' et ')}, avec ${result.mana.sources[splash]} sources de cette couleur.`,
        ];

  const missing = DECK_RULES.spells - spells.length;
  const missingReason =
    missing > 0
      ? [
          `Il manque ${plural(missing, 'carte')} jouable${missing > 1 ? 's' : ''} dans ces couleurs : ajoute des terrains ou d'autres cartes.`,
        ]
      : [];
  // Les raisons fixes d'abord, puis les forces du deck dans la place qui reste (5 au plus).
  const fixed = [...missingReason, curveReason, manaReason, ...splashReason];
  const strengths = optional.slice(0, Math.max(0, 5 - fixed.length));
  const reasons = [...missingReason, ...strengths, curveReason, manaReason, ...splashReason];
  if (reasons.length < 5) reasons.push(creatureReason);
  return reasons.slice(0, 5);
}

function cardReasons(entry: Entry, result: SearchResult): string[] {
  const reasons = [...entry.evaluation.reasons];
  for (const s of result.score.synergies) if (s.cardId === entry.card.id) reasons.push(s.reason);
  if (reasons.length === 0) {
    const role = entry.evaluation.roles[0];
    reasons.push(
      role !== undefined
        ? `${ROLE_LABELS[role]}.`
        : `Complète la courbe à ${entry.evaluation.cmc} mana${entry.evaluation.cmc > 1 ? 's' : ''}.`,
    );
  }
  if (entry.evaluation.colors.some((c) => c === result.splash)) {
    reasons.push('Carte de la couleur légère : à jouer quand le mana le permet.');
  }
  return reasons;
}

function leftOutCards(
  pool: readonly Entry[],
  result: SearchResult,
  colors: readonly Color[],
): LeftOutCard[] {
  const inDeck = new Set(result.spells.map((e) => e.card.id));
  const deckColors = result.splash === undefined ? colors : [...colors, result.splash];
  const fivePlus = result.spells.filter((e) => e.evaluation.cmc >= 5).length;
  const spellsOf = (c: Color) =>
    pool.filter((e) => e.evaluation.kind !== 'land' && e.evaluation.colors.includes(c)).length;
  return group(
    pool.filter(
      (e) =>
        e.evaluation.kind !== 'land' &&
        e.evaluation.score >= PROPOSAL_RULES.strongCard &&
        !inDeck.has(e.card.id),
    ),
  )
    .sort((a, b) => b.entry.evaluation.score - a.entry.evaluation.score)
    .slice(0, PROPOSAL_RULES.maxLeftOut)
    .map(({ entry }) => {
      const outside = entry.evaluation.colors.filter((c) => !deckColors.includes(c));
      let reason: string;
      const first = outside[0];
      if (first !== undefined) {
        const n = spellsOf(first);
        const name = COLOR_NAMES[first].f;
        reason =
          n === 1
            ? `Bonne carte, mais seule carte ${name} du lot.`
            : n <= 3
              ? `Bonne carte, mais seulement ${n} cartes ${name}s dans le lot.`
              : `Bonne carte, mais ${name}, hors des couleurs du deck.`;
      } else if (entry.evaluation.cmc >= 5) {
        reason = `Écartée : déjà ${plural(fivePlus, 'carte')} à 5 manas ou plus.`;
      } else {
        reason = 'Écartée au profit de cartes mieux notées ou mieux placées dans la courbe.';
      }
      return { card: entry.card, score: entry.evaluation.score, reason };
    });
}

function toProposal(found: SearchResult, pool: readonly Entry[], seed: string): DeckProposal {
  const { colors, splash } = playedColors(found);
  const result = { ...found, splash };
  const style = styleOf(result.spells);
  const id =
    colors.join('') + (result.splash === undefined ? '' : `+${result.splash.toLowerCase()}`);
  const stats: DeckStats = {
    creatures: countCreatures(result.spells),
    removal: result.spells.filter((e) => e.evaluation.roles.includes('removal')).length,
    curve: curveOf(result.spells),
    averageCmc: Math.round(averageCmc(result.spells) * 100) / 100,
    colorsByTurnThree: colorsByTurnThree(result, colors),
    simulation: simulate(toSimCards(result), `${seed}:${id}`, PROPOSAL_RULES.simulatedGames),
  };
  return {
    id,
    name: deckName(colors, style, result.splash),
    style,
    colors,
    splash: result.splash,
    spells: group(result.spells)
      .sort(
        (a, b) =>
          a.entry.evaluation.cmc - b.entry.evaluation.cmc ||
          b.entry.evaluation.score - a.entry.evaluation.score,
      )
      .map(({ entry, qty }) => ({
        card: entry.card,
        qty,
        score: entry.evaluation.score,
        reasons: cardReasons(entry, result),
      })),
    basics: result.mana.basics,
    nonbasicLands: group(result.mana.nonbasics).map(({ entry, qty }) => ({
      card: entry.card,
      qty,
      score: entry.evaluation.score,
      reasons: entry.evaluation.reasons,
    })),
    reasons: deckReasons(result, colors, stats),
    adjustments: result.swaps.map((s) => s.reason),
    leftOut: leftOutCards(pool, result, colors),
    stats,
    score: Math.round(result.score.total * 100) / 100,
  };
}

/**
 * Propose jusqu'à trois decks de 40 cartes à partir d'une réserve. La graine ne sert qu'à la
 * simulation : la même réserve et la même graine donnent toujours les mêmes propositions.
 */
export function recommendDecks(pool: readonly PoolCard[], seed: string): DeckProposal[] {
  const entries = toEntries(pool);
  if (!entries.some((e) => e.evaluation.kind !== 'land')) return [];
  const scorer = createDeckScorer(buildSynergyIndex(entries.map((e) => e.card)));

  const results = COLOR_PAIRS.map((pair) =>
    trySplash(searchDeck(entries, pair, scorer), entries, scorer),
  );
  results.sort((a, b) => b.score.total - a.score.total);
  const complete = results.filter((r) => r.spells.length >= PROPOSAL_RULES.minSpells);
  const candidates = complete.length > 0 ? complete : results.slice(0, 1);

  // Les meilleurs decks, assez différents : pas plus de 15 cartes en commun deux à deux.
  const chosen: SearchResult[] = [];
  for (const r of candidates) {
    if (chosen.length >= PROPOSAL_RULES.count) break;
    if (chosen.every((c) => shared(c.spells, r.spells) <= PROPOSAL_RULES.maxSharedSpells)) {
      chosen.push(r);
    }
  }
  return chosen.map((r) => toProposal(r, entries, seed));
}

/** Une carte de la réserve qui peut en remplacer une du deck, et l'effet sur le score. */
export interface SwapOption {
  card: Card;
  /** Écart de score : positif si le deck s'améliore. */
  delta: number;
  /** Ce qui s'améliore le plus, quand le deck s'améliore. */
  reason?: string | undefined;
}

/** Analyse d'un deck modifié à la main, à partir de la même réserve. */
export interface DeckAnalyzer {
  analyze(deck: readonly PoolCard[]): DeckProposal;
  /** Cartes de la réserve (ce qui n'est pas dans le deck), avec leur quantité restante. */
  reserve(deck: readonly PoolCard[]): PoolCard[];
  /** Les meilleurs remplaçants d'une carte du deck, du meilleur au moins bon. */
  swapOptions(deck: readonly PoolCard[], cardId: string, limit?: number): SwapOption[];
}

/** Sorts, terrains et score d'une liste de cartes. */
function evaluateDeck(entries: readonly Entry[], scorer: DeckScorer): SearchResult {
  const spells = entries.filter((e) => e.evaluation.kind !== 'land');
  const lands = entries.filter((e) => e.evaluation.kind === 'land' && !e.evaluation.isBasicLand);
  const splash = lightColorOf(spells);
  const extra =
    splash === undefined ? {} : { [splash]: spells.filter((e) => fixesColor(e, splash)).length };
  const mana = planMana(spells, lands, splash, extra);
  const colors = COLORS.filter(
    (c) => c !== splash && spells.some((e) => e.evaluation.colors.includes(c)),
  );
  return { colors, splash, spells, mana, score: scorer(spells, mana, splash), swaps: [] };
}

/** Prépare l'analyse des decks d'une réserve (index des synergies et probabilités partagés). */
export function createDeckAnalyzer(pool: readonly PoolCard[], seed: string): DeckAnalyzer {
  const poolEntries = toEntries(pool);
  const scorer = createDeckScorer(buildSynergyIndex(poolEntries.map((e) => e.card)));

  const reserve = (deck: readonly PoolCard[]) => {
    const used = new Map(deck.map(({ card, qty }) => [card.id, qty]));
    return pool
      .map(({ card, qty }) => ({ card, qty: qty - (used.get(card.id) ?? 0) }))
      .filter((p) => p.qty > 0);
  };

  return {
    analyze: (deck) => toProposal(evaluateDeck(toEntries(deck), scorer), poolEntries, seed),
    reserve,
    swapOptions(deck, cardId, limit = 5) {
      const entries = toEntries(deck);
      const out = entries.find((e) => e.card.id === cardId);
      if (out === undefined) return [];
      const current = evaluateDeck(entries, scorer);
      const others = entries.filter((e) => e !== out);
      return toEntries(reserve(deck))
        .filter((e, i, all) => all.findIndex((o) => o.card.id === e.card.id) === i)
        .filter((e) => e.evaluation.kind !== 'land')
        .map((add) => {
          const next = evaluateDeck([...others, add], scorer);
          const delta = Math.round((next.score.total - current.score.total) * 100) / 100;
          return {
            card: add.card,
            delta,
            reason: delta > 0 ? swapReason(add, out, current.score, next.score) : undefined,
          };
        })
        .sort((a, b) => b.delta - a.delta)
        .slice(0, limit);
    },
  };
}
