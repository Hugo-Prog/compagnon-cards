/*
 * La grille du résumé d'un booster tient dans la place libre de l'écran, sans faire défiler :
 * on cherche le nombre de colonnes qui donne les cartes les plus grandes, toutes visibles. Sur
 * un écran haut, peu de colonnes et de grandes cartes ; sur un écran bas, davantage de colonnes
 * et des cartes plus petites. Une carte garde toujours ses proportions (63 × 88) : seule sa
 * taille change.
 *
 * Calcul pur, sans écran : `BoosterSummary` mesure la place et pose le résultat.
 */

/** Les proportions d'une carte : sa hauteur pour une largeur de 1. */
const CARD_HEIGHT_RATIO = 88 / 63;

export interface SummaryGridInput {
  /** Une entrée par carte, dans l'ordre : vrai si elle a son bouton « autre face » sous elle. */
  flips: readonly boolean[];
  /** La place libre pour les cartes, marges de la grille déduites (pixels). */
  width: number;
  height: number;
  columnGap: number;
  rowGap: number;
  /** La hauteur que prend un bouton « autre face » sous sa carte, écart compris. */
  flipHeight: number;
  /** En dessous de cette largeur, une carte ne se reconnaît plus : la grille défile. */
  minCardWidth: number;
  /** Au-delà de cette largeur, agrandir les cartes n'apporte plus rien. */
  maxCardWidth: number;
}

export interface SummaryGridFit {
  columns: number;
  /** La largeur d'une carte, en pixels entiers. */
  cardWidth: number;
  /** Faux si les cartes ne tiennent pas à leur largeur minimale : la grille défile alors. */
  fits: boolean;
}

/** Le nombre de rangées qui ont au moins un bouton « autre face », pour ce nombre de colonnes. */
function rowsWithFlip(flips: readonly boolean[], columns: number): number {
  let rows = 0;
  for (let start = 0; start < flips.length; start += columns) {
    if (flips.slice(start, start + columns).some(Boolean)) rows += 1;
  }
  return rows;
}

/**
 * À largeur presque égale (5 % près), on préfère le rangement qui a le plus de colonnes : il
 * remplit la largeur de l'écran, là où quelques pixels de plus par carte laisseraient de larges
 * marges de part et d'autre d'une grille haute et étroite.
 */
const NEARLY_AS_WIDE = 0.95;

/**
 * Le rangement qui donne les plus grandes cartes sans rien faire défiler ; à largeur presque
 * égale, celui qui a le plus de colonnes (et donc le moins de rangées). Si aucune largeur d'au
 * moins `minCardWidth` ne tient, les cartes prennent cette largeur minimale, sur autant de
 * colonnes que l'écran en range, et la grille défile (`fits` est faux).
 */
export function fitSummaryGrid(input: SummaryGridInput): SummaryGridFit {
  const { flips, width, height, columnGap, rowGap, flipHeight, minCardWidth, maxCardWidth } = input;
  const count = flips.length;
  const fitting: SummaryGridFit[] = [];
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const byWidth = (width - (columns - 1) * columnGap) / columns;
    const cardHeight =
      (height - (rows - 1) * rowGap - rowsWithFlip(flips, columns) * flipHeight) / rows;
    const cardWidth = Math.floor(Math.min(byWidth, cardHeight / CARD_HEIGHT_RATIO, maxCardWidth));
    if (cardWidth >= minCardWidth) fitting.push({ columns, cardWidth, fits: true });
  }
  const widest = Math.max(...fitting.map((fit) => fit.cardWidth));
  // Les rangements sont dans l'ordre de leurs colonnes : le dernier assez large en a le plus.
  const best = fitting.findLast((fit) => fit.cardWidth >= widest * NEARLY_AS_WIDE);
  if (best) return best;
  // Rien ne tient : la largeur minimale, élargie jusqu'à remplir la rangée, et la grille défile.
  const columns = Math.max(
    1,
    Math.min(count, Math.floor((width + columnGap) / (minCardWidth + columnGap))),
  );
  const byWidth = Math.floor((width - (columns - 1) * columnGap) / columns);
  return {
    columns,
    cardWidth: Math.max(1, Math.min(maxCardWidth, Math.max(minCardWidth, byWidth))),
    fits: false,
  };
}
