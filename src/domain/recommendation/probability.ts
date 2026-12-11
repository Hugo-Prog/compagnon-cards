/**
 * Probabilités exactes de pioche : loi hypergéométrique (tirage sans remise).
 * Elles répondent à des questions comme « quelles chances d'avoir 3 terrains au tour 3 ? »
 * ou « d'avoir deux sources noires pour lancer une carte {B}{B} à temps ? ».
 */

/** Nombre de façons de choisir k objets parmi n (coefficient binomial), en nombre flottant. */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const m = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= m; i++) {
    result = (result * (n - m + i)) / i;
  }
  return result;
}

/**
 * Probabilité de tirer au moins `atLeast` cartes d'une catégorie qui en compte `successes`,
 * en piochant `draws` cartes dans un paquet de `population` cartes.
 */
export function atLeast(
  population: number,
  successes: number,
  draws: number,
  need: number,
): number {
  if (need <= 0) return 1;
  const total = choose(population, draws);
  let p = 0;
  for (let k = need; k <= Math.min(successes, draws); k++) {
    p += (choose(successes, k) * choose(population - successes, draws - k)) / total;
  }
  return Math.min(1, p);
}

/** Une catégorie de cartes du paquet (par exemple « Plaines ») et le minimum voulu. */
export interface DrawRequirement {
  count: number;
  need: number;
}

/**
 * Probabilité exacte de remplir plusieurs conditions à la fois (loi hypergéométrique
 * multivariée) : au moins `need` cartes de chaque catégorie, **et** au moins `totalNeed`
 * cartes toutes catégories réunies. Les catégories ne se recouvrent pas ; le reste du paquet
 * forme une catégorie « autres ». Le calcul énumère toutes les répartitions possibles :
 * c'est rapide pour un paquet de 40 cartes et quelques catégories.
 */
export function allOf(
  population: number,
  categories: readonly DrawRequirement[],
  draws: number,
  totalNeed = 0,
): number {
  const others = population - categories.reduce((sum, c) => sum + c.count, 0);
  const total = choose(population, draws);
  let p = 0;
  const walk = (rest: readonly DrawRequirement[], left: number, picked: number, ways: number) => {
    const [category, ...next] = rest;
    if (category === undefined) {
      if (picked >= totalNeed && left <= others) {
        p += (ways * choose(others, left)) / total;
      }
      return;
    }
    for (let k = category.need; k <= Math.min(category.count, left); k++) {
      walk(next, left - k, picked + k, ways * choose(category.count, k));
    }
  };
  walk(categories, draws, 0, 1);
  return Math.min(1, p);
}

/**
 * Cartes vues au tour `turn` : 7 en main, puis une pioche par tour.
 * Celui qui commence ne pioche pas au premier tour (cas le plus prudent, retenu par défaut).
 */
export function cardsSeenByTurn(turn: number, onThePlay = true): number {
  return 7 + turn - (onThePlay ? 1 : 0);
}

/** Composition d'un deck vue par les probabilités : terrains et sources de chaque couleur. */
export interface ManaProfile {
  deckSize: number;
  lands: number;
  /** Terrains qui produisent chaque couleur. Les terrains de base ne se recouvrent pas. */
  sources: Partial<Record<string, number>>;
}

/**
 * Chances de lancer une carte au tour égal à son coût (« dans les temps »), ou à un tour donné,
 * en commençant : assez de terrains au total, et assez de sources de chaque couleur demandée.
 * Exact pour des terrains de base ; un terrain bicolore est compté pour la couleur demandée
 * la plus rare, ce qui reste une bonne approximation.
 */
export function castOnCurve(
  profile: ManaProfile,
  pips: Partial<Record<string, number>>,
  cmc: number,
  turn: number = Math.ceil(cmc),
): number {
  const lands = Math.max(1, Math.ceil(cmc));
  const needs = Object.entries(pips).filter((e): e is [string, number] => (e[1] ?? 0) > 0);
  const categories: DrawRequirement[] = needs.map(([color, n]) => ({
    count: profile.sources[color] ?? 0,
    need: Math.ceil(n),
  }));
  const coloured = categories.reduce((sum, c) => sum + c.count, 0);
  categories.push({ count: Math.max(0, profile.lands - coloured), need: 0 });
  return allOf(profile.deckSize, categories, cardsSeenByTurn(Math.max(1, turn)), lands);
}
