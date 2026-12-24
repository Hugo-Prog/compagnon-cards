import { useMediaQuery } from './use-wide-screen';

/**
 * Un téléphone tenu en paysage : large, mais bas. C'est la requête de styles.css (écran
 * d'ouverture d'un booster, fiche d'une carte) ; une tablette ou un ordinateur, plus hauts, n'y
 * répondent pas.
 */
export const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 32rem)';

/**
 * Vrai sur un téléphone tenu en paysage, suivi en direct quand l'écran tourne. Sans
 * `matchMedia` (navigateur très ancien, tests), c'est non.
 */
export function usePhoneLandscape(): boolean {
  return useMediaQuery(PHONE_LANDSCAPE);
}
