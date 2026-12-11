/**
 * Recherche du meilleur deck pour des couleurs données, par améliorations successives :
 * on part du deck « évident » (les 23 cartes les mieux notées dans ces couleurs), puis on
 * essaie les échanges avec la réserve, une carte contre une autre puis deux contre deux, et
 * on garde chaque échange qui améliore le score, jusqu'à ce que plus rien ne l'améliore.
 * Aucun hasard : la même réserve donne toujours le même deck.
 */
import type { Color } from '../cards/card';
import { displayName } from '../cards/card';
import { rulesText } from './card-evaluation';
import {
  DECK_RULES,
  planMana,
  type DeckScore,
  type DeckScorer,
  type Entry,
  type ManaPlan,
} from './deck-score';

/** Un échange retenu, avec sa raison. */
export interface Swap {
  added: Entry;
  removed: Entry;
  reason: string;
}

export interface SearchResult {
  /** Couleurs principales demandées. */
  colors: Color[];
  splash?: Color | undefined;
  spells: Entry[];
  mana: ManaPlan;
  score: DeckScore;
  swaps: Swap[];
}

export const SEARCH_RULES = {
  /** Écart minimal pour qu'un échange compte comme une amélioration. */
  epsilon: 0.01,
  maxRounds: 40,
  /** Pour les échanges deux contre deux : les plus faibles du deck et les meilleures cartes hors du deck. */
  pairOut: 6,
  pairIn: 8,
  /** Note minimale d'une carte qui justifie une couleur légère. */
  splashMinScore: 3.5,
  maxSplashCards: 2,
  /** Pas de couleur légère sur un deck qui n'a pas déjà au moins 18 sorts… */
  splashMinSpells: 18,
  /** … ni si une de ses couleurs principales est déjà réduite à 2 cartes ou moins. */
  splashMinPerColor: 3,
} as const;

/** Une carte se lance-t-elle avec ces couleurs (les cartes incolores passent partout) ? */
export function fitsColors(entry: Entry, colors: readonly Color[]): boolean {
  return entry.evaluation.colors.every((c) => colors.includes(c));
}

/** Un sort de la réserve qui aide à produire cette couleur (« Add {G} », chercher un terrain de base). */
export function fixesColor(entry: Entry, color: Color): boolean {
  if (entry.evaluation.kind === 'land') return entry.evaluation.produces.includes(color);
  const text = rulesText(entry.card);
  return (
    text.includes(`add {${color.toLowerCase()}}`) ||
    text.includes('search your library for a basic land')
  );
}

/** Explique un échange par ce qui s'est le plus amélioré. */
export function swapReason(
  added: Entry,
  removed: Entry,
  before: DeckScore,
  after: DeckScore,
): string {
  const gains: [number, string][] = [
    [after.quality - before.quality, 'carte mieux notée'],
    [after.synergy - before.synergy, 'meilleures synergies'],
    [before.curve - after.curve, 'courbe de mana plus équilibrée'],
    [before.creatures - after.creatures, 'nombre de créatures plus proche de 15 à 17'],
    [before.mana - after.mana, 'mana plus fiable'],
  ];
  const [, why] = gains.reduce((best, g) => (g[0] > best[0] ? g : best));
  return `${displayName(added.card)} remplace ${displayName(removed.card)} : ${why}.`;
}

interface SearchState {
  spells: Entry[];
  mana: ManaPlan;
  score: DeckScore;
}

/** Recherche locale pour un ensemble de cartes jouables donné. */
function improve(
  start: Entry[],
  playable: readonly Entry[],
  evaluate: (spells: Entry[]) => SearchState,
  swaps: Swap[],
  locked: ReadonlySet<number> = new Set(),
): SearchState {
  let state = evaluate(start);
  const apply = (outs: Entry[], ins: Entry[]) => {
    const spells = state.spells.filter((e) => !outs.includes(e)).concat(ins);
    return evaluate(spells);
  };
  const reserve = () => playable.filter((e) => !state.spells.includes(e));

  // Le deck n'est pas plein : on ajoute les meilleures cartes restantes.
  while (state.spells.length < DECK_RULES.spells && reserve().length > 0) {
    const options = reserve().map((e) => apply([], [e]));
    state = options.reduce((best, o) => (o.score.total > best.score.total ? o : best));
  }

  for (let round = 0; round < SEARCH_RULES.maxRounds; round++) {
    let best: { state: SearchState; outs: Entry[]; ins: Entry[] } | undefined;
    const consider = (outs: Entry[], ins: Entry[]) => {
      const candidate = apply(outs, ins);
      const target = best?.state.score.total ?? state.score.total + SEARCH_RULES.epsilon;
      if (candidate.score.total > target) best = { state: candidate, outs, ins };
    };
    const inDeck = state.spells.filter((e) => !locked.has(e.uid));
    const outside = reserve();
    // Une carte contre une autre. Deux exemplaires d'une même carte s'échangent pareil : on n'en essaie qu'un.
    const firstCopies = (entries: Entry[]) =>
      entries.filter((e, i) => entries.findIndex((o) => o.card.id === e.card.id) === i);
    for (const out of firstCopies(inDeck))
      for (const add of firstCopies(outside)) consider([out], [add]);
    // Deux contre deux, seulement si aucun échange simple n'améliore.
    if (best === undefined) {
      const weakest = [...inDeck]
        .sort((a, b) => a.evaluation.score - b.evaluation.score)
        .slice(0, SEARCH_RULES.pairOut);
      const strongest = [...outside]
        .sort((a, b) => b.evaluation.score - a.evaluation.score)
        .slice(0, SEARCH_RULES.pairIn);
      for (const [i, a] of weakest.entries())
        for (const b of weakest.slice(i + 1))
          for (const [j, c] of strongest.entries())
            for (const d of strongest.slice(j + 1)) consider([a, b], [c, d]);
    }
    if (best === undefined) break;
    const before = state.score;
    for (const [k, added] of best.ins.entries()) {
      const removed = best.outs[k];
      if (removed !== undefined) {
        swaps.push({
          added,
          removed,
          reason: swapReason(added, removed, before, best.state.score),
        });
      }
    }
    state = best.state;
  }
  return state;
}

/** Meilleur deck dans ces deux couleurs (ou une seule), sans couleur légère. */
export function searchDeck(
  pool: readonly Entry[],
  colors: readonly Color[],
  scorer: DeckScorer,
): SearchResult {
  const landPool = pool.filter((e) => e.evaluation.kind === 'land' && !e.evaluation.isBasicLand);
  const playable = pool.filter((e) => e.evaluation.kind !== 'land' && fitsColors(e, colors));
  const evaluate = (spells: Entry[]): SearchState => {
    const mana = planMana(spells, landPool);
    return { spells, mana, score: scorer(spells, mana) };
  };
  const start = [...playable]
    .sort((a, b) => b.evaluation.score - a.evaluation.score)
    .slice(0, DECK_RULES.spells);
  const swaps: Swap[] = [];
  const state = improve(start, playable, evaluate, swaps);
  return { colors: [...colors], ...state, swaps: keptSwaps(swaps, state.spells) };
}

/** Ne garde que les échanges encore visibles dans le deck final. */
function keptSwaps(swaps: readonly Swap[], spells: readonly Entry[]): Swap[] {
  return swaps.filter((s) => spells.includes(s.added) && !spells.includes(s.removed));
}

/**
 * Essaie d'ajouter une couleur légère : une ou deux cartes fortes d'une troisième couleur, un
 * seul symbole de cette couleur chacune, et seulement si la réserve a de quoi produire ce mana.
 * Renvoie le meilleur deck, avec ou sans couleur légère.
 */
export function trySplash(
  base: SearchResult,
  pool: readonly Entry[],
  scorer: DeckScorer,
): SearchResult {
  const landPool = pool.filter((e) => e.evaluation.kind === 'land' && !e.evaluation.isBasicLand);
  let best = base;
  const main = base.colors;
  const perColor = (c: Color) => base.spells.filter((e) => e.evaluation.colors.includes(c)).length;
  if (
    base.spells.length < SEARCH_RULES.splashMinSpells ||
    main.some((c) => perColor(c) < SEARCH_RULES.splashMinPerColor)
  ) {
    return base;
  }
  for (const splash of (['W', 'U', 'B', 'R', 'G'] as const).filter((c) => !main.includes(c))) {
    const colors = [...main, splash];
    const candidates = pool
      .filter(
        (e) =>
          e.evaluation.kind !== 'land' &&
          e.evaluation.colors.includes(splash) &&
          e.evaluation.pips[splash] <= 1 &&
          e.evaluation.score >= SEARCH_RULES.splashMinScore &&
          fitsColors(e, colors),
      )
      .sort((a, b) => b.evaluation.score - a.evaluation.score)
      .slice(0, SEARCH_RULES.maxSplashCards);
    if (candidates.length === 0) continue;
    const fixerLands = landPool.filter((l) => l.evaluation.produces.includes(splash));
    const fixerSpells = pool.filter(
      (e) => e.evaluation.kind !== 'land' && fitsColors(e, main) && fixesColor(e, splash),
    );
    if (fixerLands.length === 0 && fixerSpells.length === 0) continue;

    // Les sorts qui fixent le mana restent dans le deck, ainsi que les cartes de la couleur légère.
    const required =
      fixerLands.length > 0 ? candidates : [...candidates, ...fixerSpells.slice(0, 1)];
    const locked = new Set(required.map((e) => e.uid));
    const playable = pool.filter(
      (e) => e.evaluation.kind !== 'land' && (fitsColors(e, main) || locked.has(e.uid)),
    );
    const evaluate = (spells: Entry[]): SearchState => {
      const extra = { [splash]: spells.filter((e) => fixesColor(e, splash)).length };
      const mana = planMana(spells, landPool, splash, extra);
      return { spells, mana, score: scorer(spells, mana, splash) };
    };
    const kept = [...base.spells]
      .filter((e) => !locked.has(e.uid))
      .sort((a, b) => b.evaluation.score - a.evaluation.score)
      .slice(0, DECK_RULES.spells - required.length);
    const swaps: Swap[] = [];
    const state = improve([...kept, ...required], playable, evaluate, swaps, locked);
    if (state.score.total > best.score.total + SEARCH_RULES.epsilon) {
      best = {
        colors: [...main],
        splash,
        ...state,
        swaps: keptSwaps([...base.swaps, ...swaps], state.spells),
      };
    }
  }
  return best;
}
