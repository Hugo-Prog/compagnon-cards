import { createStore } from 'zustand/vanilla';
import type { LoadSets, SetsSource } from '../../application/sets/load-sets';
import { mustRetryLater } from '../../application/shared/retry-later';
import type { SetInfo } from '../../domain/sets/set-info';

export type SetsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SetsState {
  status: SetsStatus;
  sets: SetInfo[];
  fetchedAt: Date | null;
  source: SetsSource | null;
  errorMessage: string | null;
  /** Recherche saisie par le joueur. */
  query: string;
  /** Affiche aussi les extensions numériques ou hors limité. */
  showAll: boolean;
  load: () => Promise<void>;
  setQuery: (query: string) => void;
  setShowAll: (showAll: boolean) => void;
}

export const LOAD_ERROR_MESSAGE =
  'Impossible de charger la liste des extensions. Vérifie ta connexion, puis réessaie.';

/**
 * Les appels à Scryfall sont à l'arrêt (réponse « trop de requêtes », ou aucune réponse alors
 * que l'appareil est connecté) : réessayer tout de suite n'enverrait rien, il faut patienter.
 */
export const LOAD_BUSY_MESSAGE =
  'Scryfall, la source des extensions, ne répond pas ou demande de ralentir. Patiente une minute, puis réessaie. Si cela dure, vérifie ta connexion.';

/**
 * Store Zustand de l'écran des extensions. Il reçoit le cas d'usage en paramètre :
 * la présentation ne sait pas d'où viennent les données.
 */
export function createSetsStore(loadSets: LoadSets) {
  return createStore<SetsState>()((set, get) => ({
    status: 'idle',
    sets: [],
    fetchedAt: null,
    source: null,
    errorMessage: null,
    query: '',
    showAll: false,

    async load() {
      if (get().status === 'loading') {
        return;
      }
      set({ status: 'loading', errorMessage: null });
      try {
        const { sets, fetchedAt, source } = await loadSets();
        set({ status: 'ready', sets, fetchedAt, source });
      } catch (error) {
        set({
          status: 'error',
          errorMessage: mustRetryLater(error) ? LOAD_BUSY_MESSAGE : LOAD_ERROR_MESSAGE,
        });
      }
    },

    setQuery(query) {
      set({ query });
    },

    setShowAll(showAll) {
      set({ showAll });
    },
  }));
}

export type SetsStore = ReturnType<typeof createSetsStore>;
