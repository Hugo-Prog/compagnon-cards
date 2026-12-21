import { createStore } from 'zustand/vanilla';
import type { LoadSetCards } from '../../application/cards/load-set-cards';
import type { DataSource } from '../../application/shared/cache-first';
import type { Card } from '../../domain/cards/card';
import { NO_FILTERS, type CardFilters } from '../../domain/cards/card-filters';

export interface SetCardsEntry {
  status: 'loading' | 'ready' | 'error';
  cards: Card[];
  fetchedAt: Date | null;
  source: DataSource | null;
  errorMessage: string | null;
}

export interface CardsState {
  /** Cartes chargées, par code d'extension. */
  bySet: Partial<Record<string, SetCardsEntry>>;
  /** Filtres de la galerie, par code d'extension. */
  filtersBySet: Partial<Record<string, CardFilters>>;
  load: (setCode: string) => Promise<void>;
  /**
   * Recharge les cartes d'une extension déjà chargées. Le cas d'usage garde sa politique de
   * cache : un cache encore valide est resservi, un cache d'un ancien format est renouvelé
   * (et resservi s'il n'y a pas de réseau).
   */
  reload: (setCode: string) => Promise<void>;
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

/** Store Zustand des cartes ; il reçoit le cas d'usage en paramètre. */
export function createCardsStore(loadSetCards: LoadSetCards) {
  return createStore<CardsState>()((set, get) => ({
    bySet: {},
    filtersBySet: {},

    async load(setCode) {
      const current = get().bySet[setCode];
      if (current?.status === 'loading' || current?.status === 'ready') return;

      const update = (entry: SetCardsEntry) => {
        set((s) => ({ bySet: { ...s.bySet, [setCode]: entry } }));
      };
      update({ status: 'loading', cards: [], fetchedAt: null, source: null, errorMessage: null });
      try {
        const { cards, fetchedAt, source } = await loadSetCards(setCode);
        update({ status: 'ready', cards, fetchedAt, source, errorMessage: null });
      } catch {
        update({
          status: 'error',
          cards: [],
          fetchedAt: null,
          source: null,
          errorMessage: isOffline() ? CARDS_OFFLINE_MESSAGE : CARDS_ERROR_MESSAGE,
        });
      }
    },

    async reload(setCode) {
      if (get().bySet[setCode]?.status === 'loading') return;
      set((s) => ({ bySet: { ...s.bySet, [setCode]: undefined } }));
      await get().load(setCode);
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
