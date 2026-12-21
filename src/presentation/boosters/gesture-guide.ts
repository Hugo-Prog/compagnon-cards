/*
 * Le guide des gestes ne s'affiche qu'au premier scellé, une seule fois sur l'appareil : un
 * simple drapeau dans `localStorage`, posé à la première ouverture d'un booster faite pendant
 * que le guide est affiché.
 */

const KEY = 'compagnon-cards.guide-gestes';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Vrai si le guide des gestes a déjà servi sur cet appareil. */
export function hasSeenGestureGuide(): boolean {
  return storage()?.getItem(KEY) === 'vu';
}

/** Retient que le guide des gestes a servi. */
export function markGestureGuideSeen(): void {
  try {
    storage()?.setItem(KEY, 'vu');
  } catch {
    // Stockage plein ou refusé : le guide reviendra au prochain scellé, sans gravité.
  }
}
