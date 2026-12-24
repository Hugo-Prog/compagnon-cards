/*
 * La carte tournée dans sa fiche (« Tourner à gauche », « Tourner à droite », « Rétablir ») :
 * quatre positions, par quarts de tour. L'angle de l'image est gardé en quarts de tour cumulés,
 * et non ramené entre 0 et 3 : un appui de plus à droite après trois quarts de tour mène à
 * quatre (un tour complet), pas à zéro, et la rotation animée continue ainsi dans le sens du
 * bouton, par le chemin court, au lieu de revenir en arrière de trois quarts de tour.
 */

/** La position d'une carte : le nombre de quarts de tour vers la droite depuis la carte droite. */
export type CardPosition = 0 | 1 | 2 | 3;

/** Ce que la fiche garde d'une carte tournée. */
export interface CardRotation {
  /** L'angle de l'image, en quarts de tour cumulés vers la droite (négatif : vers la gauche). */
  readonly quarts: number;
  /**
   * Vrai quand l'utilisateur a mis la carte ailleurs qu'à sa position d'arrivée : son choix
   * tient tant qu'il ne la rétablit pas. Sinon, la carte suit sa position d'arrivée.
   */
  readonly chosen: boolean;
}

/** Une carte qui vient d'arriver : personne ne l'a tournée. */
export const UNTURNED: CardRotation = { quarts: 0, chosen: false };

/** La position que donne un angle en quarts de tour cumulés. */
export function positionOf(quarts: number): CardPosition {
  return (((quarts % 4) + 4) % 4) as CardPosition;
}

/**
 * L'angle le plus proche de `from` qui met la carte à la position de `target` : le chemin le
 * plus court, d'un quart de tour au plus de chaque côté. À un demi-tour, les deux chemins se
 * valent : la carte prend celui qui la rapproche de `target`, pour défaire des tours plutôt que
 * d'en ajouter.
 */
export function nearestQuarts(from: number, target: number): number {
  const ahead = positionOf(target - from);
  if (ahead === 3) return from - 1;
  if (ahead === 2) return from > target ? from - 2 : from + 2;
  return from + ahead;
}

/**
 * L'angle à montrer : celui que l'utilisateur a choisi, sinon la position d'arrivée (`arrival`,
 * en quarts de tour), rejointe par le chemin le plus court depuis le dernier angle montré.
 */
export function shownQuarts(rotation: CardRotation, arrival: number): number {
  return rotation.chosen ? rotation.quarts : nearestQuarts(rotation.quarts, arrival);
}

/**
 * Un quart de tour de plus, vers la droite (`1`) ou vers la gauche (`-1`). Revenue par là à sa
 * position d'arrivée, la carte n'est plus tenue pour tournée.
 */
export function turned(rotation: CardRotation, arrival: number, step: 1 | -1): CardRotation {
  const quarts = shownQuarts(rotation, arrival) + step;
  return { quarts, chosen: positionOf(quarts) !== positionOf(arrival) };
}

/** « Rétablir » : la carte revient à sa position d'arrivée, par le chemin le plus court. */
export function restored(rotation: CardRotation, arrival: number): CardRotation {
  return { quarts: nearestQuarts(shownQuarts(rotation, arrival), arrival), chosen: false };
}

/** La position, dite à un lecteur d'écran après chaque appui. */
export const POSITION_LABELS: Record<CardPosition, string> = {
  0: 'Carte droite',
  1: 'Carte couchée vers la droite',
  2: 'Carte à l’envers',
  3: 'Carte couchée vers la gauche',
};
