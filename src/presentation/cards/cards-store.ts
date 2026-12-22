import { createStore } from 'zustand/vanilla';
import type { LoadSetCards } from '../../application/cards/load-set-cards';
import type { DataSource } from '../../application/shared/cache-first';
import type { Card } from '../../domain/cards/card';
import { NO_FILTERS, type CardFilters } from '../../domain/cards/card-filters';

export interface SetCardsEntry {
  status: 'loading' | 'ready' | 'error';
  cards: Card[];
  fetchedAt: Date | null;
  /**
   * D'où viennent les cartes montrées. Pendant un renouvellement (`refreshing`), ce sont celles
   * de l'appareil (« cache ») ; si le réseau échoue ensuite, elles restent (« stale-cache »).
   */
  source: DataSource | null;
  /**
   * Vrai tant que les cartes montrées sont celles, périmées, de l'appareil, et que les
   * fraîches se téléchargent : elles vont être remplacées, et une carte absente de cette
   * liste peut encore arriver.
   */
  refreshing: boolean;
  errorMessage: string | null;
}

export interface CardsState {
  /** Cartes chargées, par code d'extension. */
  bySet: Partial<Record<string, SetCardsEntry>>;
  /** Filtres de la galerie, par code d'extension. */
  filtersBySet: Partial<Record<string, CardFilters>>;
  load: (setCode: string) => Promise<void>;
  setFilters: (setCode: string, patch: Partial<CardFilters>) => void;
  resetFilters: (setCode: string) => void;
}

export const CARDS_ERROR_MESSAGE =
  'Impossible de charger les cartes de cette extension. Vérifie ta connexion, puis réessaie.';

/** Hors ligne, pour une extension jamais ouverte sur cet appareil : rien à montrer. */
export const CARDS_OFFLINE_MESSAGE =
  'Tu es hors ligne, et cette extension n’a pas encore été ouverte sur cet appareil. Ouvre-la une fois avec une connexion (ou garde-la hors ligne) pour la consulter en mode avion.';

/** Le navigateur se sait hors ligne (mode avion, réseau coupé). */
function isOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

/** Filtres en cours pour une extension (aucun filtre par défaut). */
export function filtersOf(state: CardsState, setCode: string): CardFilters {
  return state.filtersBySet[setCode] ?? NO_FILTERS;
}

/**
 * Store Zustand des cartes ; il reçoit le cas d'usage en paramètre.
 *
 * Cartes montrées tout de suite, renouvelées en arrière-plan : une extension dont les cartes
 * sont sur l'appareil, même périmées, est « prête » dès qu'elles sont lues. Les cartes fraîches
 * les remplacent à la fin du téléchargement, sans repasser par « chargement » ; si le réseau
 * échoue, celles de l'appareil restent.
 */
export function createCardsStore(loadSetCards: LoadSetCards) {
  return createStore<CardsState>()((set, get) => ({
    bySet: {},
    filtersBySet: {},

    async load(setCode) {
      // « Prête » vaut aussi pendant un renouvellement : il n'est pas lancé deux fois.
      const current = get().bySet[setCode];
      if (current?.status === 'loading' || current?.status === 'ready') return;

      const update = (entry: SetCardsEntry) => {
        set((s) => ({ bySet: { ...s.bySet, [setCode]: entry } }));
      };
      update({
        status: 'loading',
        cards: [],
        fetchedAt: null,
        source: null,
        refreshing: false,
        errorMessage: null,
      });
      try {
        const { cards, fetchedAt, source } = await loadSetCards(setCode, {
          // Des cartes périmées sur l'appareil : montrées en attendant les fraîches.
          onStale: (cache) => {
            update({
              status: 'ready',
              cards: cache.cards,
              fetchedAt: cache.fetchedAt,
              source: 'cache',
              refreshing: true,
              errorMessage: null,
            });
          },
        });
        update({
          status: 'ready',
          cards,
          fetchedAt,
          source,
          refreshing: false,
          errorMessage: null,
        });
      } catch {
        const shown = get().bySet[setCode];
        if (shown?.refreshing) {
          // Des cartes sont déjà à l'écran : elles y restent, plutôt qu'un message d'erreur.
          update({ ...shown, source: 'stale-cache', refreshing: false });
          return;
        }
        update({
          status: 'error',
          cards: [],
          fetchedAt: null,
          source: null,
          refreshing: false,
          errorMessage: isOffline() ? CARDS_OFFLINE_MESSAGE : CARDS_ERROR_MESSAGE,
        });
      }
    },

    setFilters(setCode, patch) {
      set((s) => ({
        filtersBySet: { ...s.filtersBySet, [setCode]: { ...filtersOf(s, setCode), ...patch } },
      }));
    },

    resetFilters(setCode) {
      set((s) => ({ filtersBySet: { ...s.filtersBySet, [setCode]: NO_FILTERS } }));
    },
  }));
}

export type CardsStore = ReturnType<typeof createCardsStore>;
