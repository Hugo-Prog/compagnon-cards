import { useSyncExternalStore } from 'react';

/*
 * La taille des cartes de la galerie, comme le zoom d'une recherche d'images : plus grandes,
 * moins par ligne ; plus petites, davantage. Une préférence de l'appareil, gardée dans
 * `localStorage` (un grand écran n'a pas les mêmes besoins qu'un téléphone).
 */

const KEY = 'compagnon-cards.taille-cartes';
/** Crans du zoom : 0 (les plus petites) à `MAX_ZOOM` (les plus grandes). */
export const MAX_ZOOM = 4;
/** Le cran de départ : trois cartes par ligne sur téléphone, des cartes moyennes ailleurs. */
export const DEFAULT_ZOOM = 1;

export function parseZoom(raw: string | null): number {
  const n = Number(raw);
  return raw !== null && Number.isInteger(n) && n >= 0 && n <= MAX_ZOOM ? n : DEFAULT_ZOOM;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

let current = parseZoom(storage()?.getItem(KEY) ?? null);
const listeners = new Set<() => void>();

/** Change la taille des cartes, bornée aux crans possibles. */
export function setCardZoom(level: number): void {
  current = Math.min(MAX_ZOOM, Math.max(0, Math.round(level)));
  try {
    storage()?.setItem(KEY, String(current));
  } catch {
    // Stockage plein : le réglage vaut pour cette visite.
  }
  for (const listener of listeners) listener();
}

/** Relit le réglage gardé (les tests vident `localStorage`). */
export function reloadCardZoom(): void {
  current = parseZoom(storage()?.getItem(KEY) ?? null);
  for (const listener of listeners) listener();
}

/** La taille des cartes ; l'écran suit ses changements. */
export function useCardZoom(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
