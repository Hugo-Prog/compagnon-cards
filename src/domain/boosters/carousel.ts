/*
 * Le carrousel des boosters d'un scellé : les sachets sont posés en cercle et tournent autour
 * d'un axe vertical ; celui du milieu, face à soi, est celui qu'on ouvre. Fonctions pures, sans
 * navigateur : l'écran garde une position entière (qui peut dépasser le nombre de boosters, pour
 * tourner sans à-coup d'un tour à l'autre) et en déduit l'angle du cercle et le booster du milieu.
 */

/** Angle entre deux boosters voisins du cercle, en degrés (60° pour 6 boosters). */
export function stepAngle(count: number): number {
  return 360 / Math.max(1, count);
}

/** Le numéro du booster (de 0 à `count - 1`) pour une position quelconque du carrousel. */
export function wrapIndex(position: number, count: number): number {
  if (count <= 0) return 0;
  return ((position % count) + count) % count;
}

/** Rotation du cercle (degrés) qui amène la position donnée au milieu. */
export function ringRotation(position: number, count: number): number {
  return -position * stepAngle(count);
}

/**
 * Le plus court chemin (en nombre de crans, signé) du booster `from` au booster `to` : on
 * tourne dans le sens qui demande le moins de crans ; à égalité, vers l'avant.
 */
export function shortestSteps(from: number, to: number, count: number): number {
  if (count <= 0) return 0;
  const forward = wrapIndex(to - from, count);
  return forward > count / 2 ? forward - count : forward;
}

/** Part de la largeur d'un sachet à glisser pour tourner d'un cran. */
export const DRAG_STEP_WIDTH = 0.6;

/**
 * Le nombre de crans à tourner après un glissement horizontal de `dx` pixels sur un sachet de
 * `width` pixels : glisser vers la gauche amène le booster suivant. Un petit glissement (moins
 * d'un tiers de cran) ne tourne pas.
 */
export function dragSteps(dx: number, width: number): number {
  if (width <= 0) return 0;
  const steps = -dx / (width * DRAG_STEP_WIDTH);
  return Math.abs(steps) < 1 / 3 ? 0 : Math.round(steps) || Math.sign(steps);
}

/** L'angle (degrés) dont le cercle suit le doigt pendant un glissement, avant de s'arrêter. */
export function dragAngle(dx: number, width: number, count: number): number {
  if (width <= 0) return 0;
  return (dx / (width * DRAG_STEP_WIDTH)) * stepAngle(count);
}

/**
 * Le prochain booster encore fermé après `index`, en tournant vers l'avant (le booster lui-même
 * en dernier) ; `undefined` quand tous sont ouverts.
 */
export function nextUnopened(
  index: number,
  opened: ReadonlySet<number>,
  count: number,
): number | undefined {
  for (let step = 1; step <= count; step += 1) {
    const candidate = wrapIndex(index + step, count);
    if (!opened.has(candidate)) return candidate;
  }
  return undefined;
}

/**
 * Le numéro (à partir de 1) du booster qu'on s'apprête à ouvrir, pour l'en-tête « Booster n sur
 * 6 » : un de plus que les boosters déjà ouverts, sans dépasser le nombre de boosters.
 */
export function boosterNumber(openedCount: number, count: number): number {
  return Math.min(Math.max(1, count), openedCount + 1);
}
