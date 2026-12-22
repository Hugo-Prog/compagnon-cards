import { useSyncExternalStore } from 'react';

/*
 * « Toutes les versions » : la galerie d'une extension montre-t-elle aussi les impressions qui
 * ne diffèrent d'une autre que par la langue ou la finition (voir `hiddenVersions`) ? Non par
 * défaut. Une préférence de l'appareil, gardée dans `localStorage`, comme la taille des cartes.
 */

const KEY = 'compagnon-cards.toutes-versions';
const ON = 'oui';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function read(): boolean {
  try {
    return storage()?.getItem(KEY) === ON;
  } catch {
    return false;
  }
}

let current = read();
const listeners = new Set<() => void>();

/** Montre toutes les versions dans la galerie, ou une seule par carte. */
export function setAllVersions(all: boolean): void {
  current = all;
  try {
    if (all) storage()?.setItem(KEY, ON);
    else storage()?.removeItem(KEY);
  } catch {
    // Stockage plein ou refusé : le réglage vaut pour cette visite.
  }
  for (const listener of listeners) listener();
}

/** Relit le réglage gardé (les tests vident `localStorage`). */
export function reloadAllVersions(): void {
  current = read();
  for (const listener of listeners) listener();
}

/** Vrai si la galerie montre toutes les versions ; l'écran suit les changements. */
export function useAllVersions(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
