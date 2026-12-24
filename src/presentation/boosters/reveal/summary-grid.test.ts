import { describe, expect, it } from 'vitest';
import { fitSummaryGrid, type SummaryGridInput } from './summary-grid';

/*
 * Le rangement des cartes du résumé d'un booster dans la place libre : les plus grandes cartes
 * qui tiennent toutes, sans faire défiler. Les tailles sont celles d'écrans réels, marges de
 * la grille déduites.
 */

const sansBouton = (cartes: number) => Array.from({ length: cartes }, () => false);

const place = (autres: Partial<SummaryGridInput>): SummaryGridInput => ({
  flips: sansBouton(14),
  width: 288,
  height: 340,
  columnGap: 10,
  rowGap: 12,
  flipHeight: 49,
  minCardWidth: 44,
  maxCardWidth: 160,
  ...autres,
});

/** La hauteur que prend le rangement : ses rangées, leurs écarts et leurs boutons. */
function hauteur(entree: SummaryGridInput, colonnes: number, largeur: number): number {
  const rangees = Math.ceil(entree.flips.length / colonnes);
  let boutons = 0;
  for (let debut = 0; debut < entree.flips.length; debut += colonnes) {
    if (entree.flips.slice(debut, debut + colonnes).some(Boolean)) boutons += 1;
  }
  return (
    rangees * ((largeur * 88) / 63) + (rangees - 1) * entree.rowGap + boutons * entree.flipHeight
  );
}

describe('rangement des cartes du résumé', () => {
  it('range 14 cartes sur un écran haut : peu de colonnes, de grandes cartes', () => {
    // Téléphone de 445 × 815 : la hauteur borne les cartes, sur quatre colonnes.
    const entree = place({ width: 413, height: 565 });
    const rangement = fitSummaryGrid(entree);
    expect(rangement).toEqual({ columns: 4, cardWidth: 94, fits: true });
    expect(hauteur(entree, 4, 94)).toBeLessThanOrEqual(565);
  });

  it('passe à plus de colonnes et à des cartes plus petites quand la hauteur manque', () => {
    // Téléphone de 320 × 568 : quatre rangées de grandes cartes ne tiennent plus.
    expect(fitSummaryGrid(place({ width: 288, height: 300 }))).toEqual({
      columns: 5,
      cardWidth: 49,
      fits: true,
    });
    // Téléphone couché : deux rangées de sept.
    expect(fitSummaryGrid(place({ width: 560, height: 280 }))).toEqual({
      columns: 7,
      cardWidth: 71,
      fits: true,
    });
  });

  it('à largeur presque égale, remplit la largeur de l’écran plutôt que sa hauteur', () => {
    // Téléphone de 412 × 915 : trois colonnes donneraient des cartes de 88 px sur cinq rangées,
    // entre deux larges marges ; quatre colonnes, des cartes de 87 px d'un bord à l'autre.
    expect(fitSummaryGrid(place({ width: 380, height: 665, columnGap: 9.6 }))).toEqual({
      columns: 4,
      cardWidth: 87,
      fits: true,
    });
    // Un écart net, lui, l'emporte : quatre colonnes de 145 px plutôt que cinq de 126.
    expect(fitSummaryGrid(place({ width: 672, height: 849 })).columns).toBe(4);
  });

  it('compte la place des boutons « autre face », rangée par rangée', () => {
    const entree = place({ width: 413, height: 565 });
    const sans = fitSummaryGrid(entree);
    // Un bouton dans la première rangée, puis un dans chaque rangée de quatre.
    const un = fitSummaryGrid({ ...entree, flips: entree.flips.map((_, i) => i === 0) });
    const partout = { ...entree, flips: entree.flips.map((_, i) => i % 4 === 0) };
    const quatre = fitSummaryGrid(partout);
    expect(un.cardWidth).toBeLessThan(sans.cardWidth);
    expect(quatre.cardWidth).toBeLessThan(un.cardWidth);
    expect(quatre.fits).toBe(true);
    expect(hauteur(partout, quatre.columns, quatre.cardWidth)).toBeLessThanOrEqual(565);
    // Deux boutons dans la même rangée ne prennent la place que d'un.
    const voisins = fitSummaryGrid({ ...entree, flips: entree.flips.map((_, i) => i < 2) });
    expect(voisins).toEqual(un);
  });

  it('tient toujours dans la place donnée, largeur et hauteur', () => {
    for (const cartes of [1, 5, 12, 13, 14, 15, 16]) {
      for (const [width, height] of [
        [288, 300],
        [328, 380],
        [413, 565],
        [560, 280],
        [672, 668],
        [1200, 200],
      ] as const) {
        const entree = place({
          flips: Array.from({ length: cartes }, (_, i) => i % 3 === 0),
          width,
          height,
        });
        const { columns, cardWidth, fits } = fitSummaryGrid(entree);
        if (!fits) continue;
        expect(columns * cardWidth + (columns - 1) * entree.columnGap).toBeLessThanOrEqual(width);
        expect(hauteur(entree, columns, cardWidth)).toBeLessThanOrEqual(height);
        expect(cardWidth).toBeGreaterThanOrEqual(entree.minCardWidth);
        expect(cardWidth).toBeLessThanOrEqual(entree.maxCardWidth);
      }
    }
  });

  it('ne grandit pas au-delà de la largeur maximale, sur une seule rangée si elle tient', () => {
    // Un très grand écran : trois cartes resteraient côte à côte, à leur taille maximale.
    expect(fitSummaryGrid(place({ flips: sansBouton(3), width: 2000, height: 2000 }))).toEqual({
      columns: 3,
      cardWidth: 160,
      fits: true,
    });
  });

  it('fait défiler la grille quand les cartes passeraient sous leur largeur minimale', () => {
    // Un écran minuscule : cinq colonnes de cartes à peine plus larges que le minimum.
    const entree = place({ width: 288, height: 120 });
    const rangement = fitSummaryGrid(entree);
    expect(rangement).toEqual({ columns: 5, cardWidth: 49, fits: false });
    expect(hauteur(entree, 5, 49)).toBeGreaterThan(120);
    // Plus étroit qu'une carte : une colonne, à la largeur minimale.
    expect(fitSummaryGrid(place({ width: 30, height: 120 }))).toEqual({
      columns: 1,
      cardWidth: 44,
      fits: false,
    });
  });
});
