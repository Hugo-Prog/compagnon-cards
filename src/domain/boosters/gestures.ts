/*
 * Reconnaissance des gestes sur un sachet, à partir des points du pointeur (doigt, souris ou
 * stylet) : fonction pure, sans navigateur. L'écran relève les points (x, y, temps) entre
 * l'appui et le relâchement, et le rectangle du sachet ; cette fonction dit quel geste c'était.
 * Les seuils sont relatifs à la taille du sachet, pour valoir sur téléphone comme sur ordinateur.
 */

/** Un point du pointeur : position à l'écran, en pixels, et temps, en millisecondes. */
export interface PointerSample {
  x: number;
  y: number;
  t: number;
}

/** Le rectangle du sachet à l'écran, en pixels. */
export interface SachetRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Les gestes qu'on reconnaît sur le sachet (le sceau compte ses touchers à part). */
export type RecognizedGesture =
  'haut' | 'travers' | 'bas-haut' | 'fronde' | 'appui-long' | 'toucher' | 'secousse';

/** Au-delà de ce déplacement (pixels), ce n'est plus un toucher ni un appui. */
export const TAP_SLOP = 10;
/** Un appui immobile d'au moins cette durée (ms) est un appui long. */
export const LONG_PRESS_MS = 550;
/** Part de la largeur du sachet à parcourir pour un glissement horizontal. */
export const SWIPE_WIDTH = 0.35;
/** Part de la hauteur du sachet à parcourir pour un glissement vertical. */
export const SWIPE_HEIGHT = 0.2;
/** Le haut du sachet : sa bande supérieure, sur cette part de la hauteur. */
export const TOP_BAND = 0.25;
/** Un mouvement de secousse parcourt au moins cette part de la largeur. */
export const SHAKE_SWING = 0.12;
/** Trois allers-retours : six mouvements, alternativement vers la droite et vers la gauche. */
export const SHAKE_SWINGS = 6;
/** Une secousse est rapide : tous ses mouvements tiennent dans cette durée (ms). */
export const SHAKE_MAX_MS = 2000;

/**
 * Les mouvements horizontaux d'un tracé : chaque fois que le pointeur repart dans l'autre sens
 * après avoir parcouru au moins `minSwing` pixels, un mouvement est compté.
 */
function horizontalSwings(points: readonly PointerSample[], minSwing: number): number {
  let swings = 0;
  let direction = 0;
  let anchor = points[0]?.x ?? 0;
  for (const { x } of points) {
    const delta = x - anchor;
    if (direction >= 0 && delta <= -minSwing) {
      // Repart vers la gauche après assez de chemin.
      swings += 1;
      direction = -1;
      anchor = x;
    } else if (direction <= 0 && delta >= minSwing) {
      swings += 1;
      direction = 1;
      anchor = x;
    } else if ((direction > 0 && x > anchor) || (direction < 0 && x < anchor)) {
      // Toujours dans le même sens : le point le plus loin devient le repère.
      anchor = x;
    }
  }
  return swings;
}

/**
 * Le geste que dessinent les points du pointeur sur le sachet, ou null s'il n'en est aucun :
 * - `secousse` : au moins trois allers-retours rapides de gauche à droite ;
 * - `toucher` / `appui-long` : presque aucun mouvement, bref ou d'au moins `LONG_PRESS_MS` ;
 * - `haut` : glissement surtout horizontal le long du haut du sachet (couper ou tirer la bande) ;
 * - `travers` : glissement surtout horizontal plus bas, en travers du sachet (arracher) ;
 * - `bas-haut` : glissement surtout vertical vers le haut ;
 * - `fronde` : sachet tiré vers le bas puis lâché.
 */
export function recognizeGesture(
  points: readonly PointerSample[],
  rect: SachetRect,
): RecognizedGesture | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (first === undefined || last === undefined || rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  const duration = last.t - first.t;
  const swings = horizontalSwings(points, Math.max(TAP_SLOP, rect.width * SHAKE_SWING));
  if (swings >= SHAKE_SWINGS && duration <= SHAKE_MAX_MS) return 'secousse';

  const moved = Math.max(...points.map((p) => Math.hypot(p.x - first.x, p.y - first.y)));
  if (moved <= TAP_SLOP) return duration >= LONG_PRESS_MS ? 'appui-long' : 'toucher';

  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const horizontal = Math.abs(dx) >= rect.width * SWIPE_WIDTH && Math.abs(dx) > Math.abs(dy);
  if (horizontal) {
    // Hauteur moyenne du tracé : dans la bande du haut (ou juste au-dessus du sachet).
    const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    return meanY <= rect.top + rect.height * TOP_BAND ? 'haut' : 'travers';
  }
  const vertical = Math.abs(dy) >= rect.height * SWIPE_HEIGHT && Math.abs(dy) > Math.abs(dx);
  if (vertical) return dy < 0 ? 'bas-haut' : 'fronde';
  return null;
}
