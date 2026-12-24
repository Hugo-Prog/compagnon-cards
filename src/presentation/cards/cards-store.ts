import { createStore } from 'zustand/vanilla';
import { UnavailableSetError, type LoadSetCards } from '../../application/cards/load-set-cards';
import type { DataSource } from '../../application/shared/cache-first';
import { mustRetryLater } from '../../application/shared/retry-later';
import type { Card } from '../../domain/cards/card';
import { NO_FILTERS, type CardFilters } from '../../domain/cards/card-filters';
import { unavailableSet } from '../../domain/sets/unavailable-sets';

export interface SetCardsEntry {
  status: 'loading' | 'ready' | 'error';
  cards: Card[];
  fetchedAt: Date | null;
  /**
   * D'où viennent les cartes montrées. Tant que `refreshing` est vrai, ce sont celles de
   * l'appareil (« cache ») ; si le réseau échoue ensuite, elles restent (« stale-cache »).
   */
  source: DataSource | null;
  /**
   * Vrai tant que les cartes montrées sont celles de l'appareil et que le chargement n'a pas
   * fini : il vérifie qu'elles sont à jour (liste des extensions) et, périmées, télécharge les
   * fraîches. Elles peuvent donc encore être remplacées, et une carte absente de cette liste
   * peut encore arriver.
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
  /**
   * Relit les cartes d'une extension déjà affichée, sans repasser par « chargement » : à
   * appeler quand elles ont pu être rechargées en dehors de ce store (téléchargement pour le
   * hors ligne). Sans effet si l'extension n'est pas affichée ; en cas d'échec, l'écran
   * garde ce qu'il montre.
   */
  refresh: (setCode: string) => Promise<void>;
  setFilters: (setCode: string, patch: Partial<CardFilters>) => void;
  resetFilters: (setCode: string) => void;
}

export const CARDS_ERROR_MESSAGE =
  'Impossible de charger les cartes de cette extension. Vérifie ta connexion, puis réessaie.';

/** Hors ligne, pour une extension jamais ouverte sur cet appareil : rien à montrer. */
export const CARDS_OFFLINE_MESSAGE =
  'Tu es hors ligne, et cette extension n’a pas encore été ouverte sur cet appareil. Ouvre-la une fois avec une connexion (ou garde-la hors ligne) pour la consulter en mode avion.';

/**
 * Les appels à Scryfall sont à l'arrêt (réponse « trop de requêtes », ou aucune réponse alors
 * que l'appareil est connecté) : réessayer tout de suite n'enverrait rien, il faut patienter.
 */
export const CARDS_BUSY_MESSAGE =
  'Scryfall, la source des cartes, ne répond pas ou demande de ralentir. Patiente une minute, puis réessaie. Si cela dure, vérifie ta connexion.';

/**
 * L'extension est de celles que l'appli ne propose pas (trop de cartes pour être chargée) :
 * ce n'est ni le réseau ni Scryfall, et réessayer ne changerait rien.
 */
export function unavailableSetMessage(setCode: string): string {
  const name = unavailableSet(setCode)?.name ?? setCode.toUpperCase();
  return `« ${name} » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici.`;
}

/** Le navigateur se sait hors ligne (mode avion, réseau coupé). */
function isOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

/** Message d'erreur selon la cause : extension non proposée, hors ligne, appels à l'arrêt, ou autre. */
function errorMessageFor(error: unknown): string {
  if (error instanceof UnavailableSetError) return unavailableSetMessage(error.setCode);
  if (isOffline()) return CARDS_OFFLINE_MESSAGE;
  return mustRetryLater(error) ? CARDS_BUSY_MESSAGE : CARDS_ERROR_MESSAGE;
}

/** Filtres en cours pour une extension (aucun filtre par défaut). */
export function filtersOf(state: CardsState, setCode: string): CardFilters {
  return state.filtersBySet[setCode] ?? NO_FILTERS;
}

/**
 * Store Zustand des cartes ; il reçoit le cas d'usage en paramètre.
 *
 * Cartes montrées tout de suite, renouvelées en arrière-plan : une extension dont les cartes
 * sont sur l'appareil, à jour ou périmées, est « prête » dès qu'elles sont lues, sans attendre
 * la liste des extensions ni Scryfall. Périmées, les cartes fraîches les remplacent à la fin du
 * téléchargement, sans repasser par « chargement » ; si le réseau échoue, celles de l'appareil
 * restent.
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
          // Des cartes sur l'appareil : montrées en attendant de les savoir à jour, ou que les
          // fraîches arrivent.
          onDeviceCards: (device) => {
            update({
              status: 'ready',
              cards: device.cards,
              fetchedAt: device.fetchedAt,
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
      } catch (error) {
        const shown = get().bySet[setCode];
        if (shown?.status === 'ready') {
          // Des cartes sont déjà à l'écran : elles y restent, plutôt qu'un message d'erreur,
          // quelle que soit la cause (réseau coupé, appels à Scryfall à l'arrêt après un 429…).
          // Encore en renouvellement, ce sont celles de l'appareil, servies faute de mieux ;
          // sinon `refresh` les a déjà relues, et elles gardent leur origine.
          update({
            ...shown,
            source: shown.refreshing ? 'stale-cache' : shown.source,
            refreshing: false,
          });
          return;
        }
        update({
          status: 'error',
          cards: [],
          fetchedAt: null,
          source: null,
          refreshing: false,
          errorMessage: errorMessageFor(error),
        });
      }
    },

    async refresh(setCode) {
      if (get().bySet[setCode]?.status !== 'ready') return;
      try {
        const { cards, fetchedAt, source } = await loadSetCards(setCode);
        set((s) => ({
          bySet: {
            ...s.bySet,
            [setCode]: {
              status: 'ready',
              cards,
              fetchedAt,
              source,
              // Un résultat complet : ces cartes ne sont plus « en attente d'être confirmées »,
              // même si un chargement lancé avant court encore (il remettra le sien).
              refreshing: false,
              errorMessage: null,
            },
          },
        }));
      } catch {
        // Les cartes affichées restent en place.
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
