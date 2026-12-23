import type { PauseStore } from './request-queue';

/** Clé de `localStorage` : fin de l'arrêt des appels à l'API Scryfall, en millisecondes depuis 1970. */
export const SCRYFALL_PAUSE_KEY = 'compagnon-cards.scryfall.pause-jusqu-a';

/** `localStorage` du navigateur, s'il existe et s'il est accessible. */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Garde la fin de l'arrêt qui suit une réponse 429 dans `localStorage` : l'arrêt survit au
 * rechargement de la page et vaut pour tous les onglets de l'appli. Sans `localStorage`
 * (navigation privée, accès refusé), rien n'est gardé : l'arrêt ne vaut que pour la page.
 */
export function localStoragePauseStore(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = browserStorage(),
): PauseStore {
  return {
    // Une lecture ou une écriture refusée (quota, accès bloqué) est rattrapée par la file.
    read() {
      const until = Number(storage?.getItem(SCRYFALL_PAUSE_KEY) ?? Number.NaN);
      return Number.isFinite(until) ? until : null;
    },
    write(until) {
      storage?.setItem(SCRYFALL_PAUSE_KEY, String(until));
    },
  };
}
