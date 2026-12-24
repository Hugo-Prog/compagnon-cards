import { useMediaQuery } from './use-wide-screen';

/**
 * Un écran large, mais bas : la requête de styles.css pour l'écran d'ouverture d'un booster.
 * Un téléphone tenu en paysage y répond ; une tablette ou un ordinateur, plus hauts, non. Mais
 * une fenêtre d'ordinateur basse, ou un petit écran d'ordinateur très zoomé, y répond aussi.
 */
export const LOW_LANDSCAPE = '(orientation: landscape) and (max-height: 32rem)';

/**
 * Un téléphone tenu en paysage : un écran large et bas, que l'on touche du doigt (c'est son
 * pointeur principal). La précision du pointeur écarte l'ordinateur, que l'on ne tourne pas dans
 * sa main : sa fenêtre, même basse, garde les cartes droites (« sur ordinateur, rien ne change »).
 */
export const PHONE_LANDSCAPE = `${LOW_LANDSCAPE} and (pointer: coarse)`;

/**
 * Vrai sur un téléphone tenu en paysage, suivi en direct quand l'écran tourne. Sans
 * `matchMedia` (navigateur très ancien, tests), c'est non.
 */
export function usePhoneLandscape(): boolean {
  return useMediaQuery(PHONE_LANDSCAPE);
}
