/**
 * Terrains de base suggérés : règle du cahier des charges. Pour chaque couleur, la part de
 * ses symboles de mana parmi les sorts du deck, multipliée par le nombre de terrains,
 * arrondie ; une couleur présente reçoit au moins un terrain.
 */
import { COLORS, type Color } from '../cards/card';

export type ColorCounts = Record<Color, number>;

export const NO_COLORS: ColorCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };

/** Nombre de terrains conseillé pour 40 cartes ; 16 si la courbe est très basse. */
export const DEFAULT_LAND_COUNT = 17;

/**
 * Répartit `lands` terrains de base. L'arrondi suit la méthode du plus fort reste, pour que
 * le total tombe juste ; chaque couleur présente garde au moins un terrain.
 */
export function splitBasicLands(pips: ColorCounts, lands = DEFAULT_LAND_COUNT): ColorCounts {
  const present = COLORS.filter((c) => pips[c] > 0);
  const result: ColorCounts = { ...NO_COLORS };
  if (present.length === 0 || lands <= 0) return result;

  const totalPips = present.reduce((sum, c) => sum + pips[c], 0);
  const free = lands - present.length;
  if (free < 0) {
    // Plus de couleurs que de terrains : un terrain par couleur, les plus demandées d'abord.
    for (const c of [...present].sort((a, b) => pips[b] - pips[a]).slice(0, lands)) result[c] = 1;
    return result;
  }
  // Un terrain garanti par couleur, puis le reste au prorata des symboles.
  const exact = present.map((c) => ({ c, share: (pips[c] / totalPips) * free }));
  for (const { c, share } of exact) result[c] = 1 + Math.floor(share);
  let left = lands - present.reduce((sum, c) => sum + result[c], 0);
  for (const { c } of [...exact].sort(
    (a, b) => (b.share % 1) - (a.share % 1) || pips[b.c] - pips[a.c],
  )) {
    if (left <= 0) break;
    result[c] += 1;
    left -= 1;
  }
  return result;
}
