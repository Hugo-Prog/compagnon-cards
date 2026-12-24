import { createStore } from 'zustand/vanilla';
import {
  UnavailableSetError,
  type LoadSetCards,
  type SetCardsProgress,
} from '../../application/cards/load-set-cards';
import type { DataSource } from '../../application/shared/cache-first';
import { mustRetryLater } from '../../application/shared/retry-later';
import type { Card } from '../../domain/cards/card';
import { NO_FILTERS, type CardFilters } from '../../domain/cards/card-filters';
import { unavailableSet } from '../../domain/sets/unavailable-sets';

export interface SetCardsEntry {
  /**
   * « ready » : la liste des cartes est complète (du cache ou du réseau). Tant qu'elle ne l'est
   * pas, l'état reste « loading », ou « error » si le chargement s'est arrêté : les écrans qui
   * ont besoin de toutes les cartes (decks proposés, « Garder hors ligne »…) n'ont qu'à
   * attendre « ready », comme avant.
   */
  status: 'loading' | 'ready' | 'error';
  /**
   * Les cartes affichables. Complètes quand l'état est « ready ». Pendant un premier
   * téléchargement (« loading ») ou après son arrêt en route (« error »), celles des pages
   * déjà reçues : voir `incomplete`.
   */
  cards: Card[];
  /**
   * Vrai quand `cards` n'est qu'une partie de l'extension : un premier téléchargement est en
   * cours, ou s'est arrêté en route (réseau coupé, Scryfall demande de ralentir). Une recherche
   * ne porte alors que sur les cartes déjà reçues. Toujours faux quand l'état est « ready ».
   */
  incomplete: boolean;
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
  /**
   * Après un arrêt en route : où en était le chargement qui a apporté les cartes montrées
   * (l'étape, les cartes reçues). Gardé dans l'entrée, et non relu dans `downloads` : un autre écran peut
   * relancer le téléchargement de la même extension et s'arrêter ailleurs, sans que les cartes
   * montrées ici aient changé. Un nouvel essai arrêté avant de les avoir rattrapées ne le change
   * pas non plus. Absent sans arrêt, et pendant un nouvel essai.
   */
  stopped?: SetCardsProgress | undefined;
}

export interface CardsState {
  /** Cartes chargées, par code d'extension. */
  bySet: Partial<Record<string, SetCardsEntry>>;
  /** Filtres de la galerie, par code d'extension. */
  filtersBySet: Partial<Record<string, CardFilters>>;
  /**
   * Avancement du téléchargement des cartes de chaque extension (code en minuscules), quel que
   * soit l'écran qui l'a demandé : galerie, lot, scellé simulé, « Garder hors ligne »… Absent
   * tant qu'aucune requête n'est partie pour elle : une extension servie par le cache n'a pas
   * d'avancement, et aucune barre à montrer. Un téléchargement fini y reste, à l'état « done ».
   */
  downloads: Partial<Record<string, SetCardsProgress>>;
  /**
   * Retient l'avancement d'un téléchargement. La racine de composition y branche tous les
   * téléchargements de l'appli ; le chargement du store y passe aussi de lui-même.
   */
  noteDownload: (setCode: string, progress: SetCardsProgress) => void;
  /**
   * Charge les cartes d'une extension. Sans effet si elles sont déjà chargées ou en cours de
   * chargement. Après un échec, c'est « Réessayer » : les cartes déjà reçues restent montrées,
   * et seule la suite est redemandée si l'arrêt est récent.
   */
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

/** Le nombre de cartes montrées en français. */
function frenchCount(cards: readonly Card[]): number {
  return cards.reduce((count, card) => count + (card.lang === 'fr' ? 1 : 0), 0);
}

/** Filtres en cours pour une extension (aucun filtre par défaut). */
export function filtersOf(state: CardsState, setCode: string): CardFilters {
  return state.filtersBySet[setCode] ?? NO_FILTERS;
}

/**
 * Avancement du téléchargement des cartes d'une extension, s'il y en a eu un depuis l'ouverture
 * de l'appli (voir `CardsState.downloads`).
 */
export function downloadOf(
  state: Pick<CardsState, 'downloads'>,
  setCode: string,
): SetCardsProgress | undefined {
  return state.downloads[setCode.toLowerCase()];
}

/**
 * Store Zustand des cartes ; il reçoit le cas d'usage en paramètre.
 *
 * Cartes montrées tout de suite, renouvelées en arrière-plan : une extension dont les cartes
 * sont sur l'appareil, à jour ou périmées, est « prête » dès qu'elles sont lues, sans attendre
 * la liste des extensions ni Scryfall. Périmées, les cartes fraîches les remplacent à la fin du
 * téléchargement, sans repasser par « chargement » ; si le réseau échoue, celles de l'appareil
 * restent.
 *
 * Premier téléchargement, au fil des pages : l'extension reste « en chargement » jusqu'à la
 * dernière page, mais ses cartes arrivent dans `cards` dès la première (`incomplete` le dit),
 * et `downloads` dit où en est le téléchargement. S'il s'arrête en route, l'état passe à
 * « erreur » avec son message, et les cartes reçues restent.
 *
 * Chaque extension a son entrée et le store vit hors des écrans : quitter l'écran ou changer
 * d'extension en plein téléchargement ne mélange rien et ne met à jour aucun écran démonté. Le
 * téléchargement va jusqu'au bout, et l'extension est prête à la prochaine visite.
 */
export function createCardsStore(loadSetCards: LoadSetCards) {
  return createStore<CardsState>()((set, get) => ({
    bySet: {},
    filtersBySet: {},
    downloads: {},

    noteDownload(setCode, progress) {
      const code = setCode.toLowerCase();
      // Le même pas arrive par deux chemins (le chargement du store, et la racine de
      // composition) : il n'est retenu qu'une fois.
      if (get().downloads[code] === progress) return;
      set((s) => ({ downloads: { ...s.downloads, [code]: progress } }));
    },

    async load(setCode) {
      // « Prête » vaut aussi pendant un renouvellement : il n'est pas lancé deux fois.
      const current = get().bySet[setCode];
      if (current?.status === 'loading' || current?.status === 'ready') return;

      const update = (entry: SetCardsEntry) => {
        set((s) => ({ bySet: { ...s.bySet, [setCode]: entry } }));
      };
      // Un nouvel essai après un arrêt en route : les cartes déjà reçues restent à l'écran.
      const kept = current?.incomplete ? current.cards : [];
      update({
        status: 'loading',
        cards: kept,
        incomplete: kept.length > 0,
        fetchedAt: null,
        source: null,
        refreshing: false,
        errorMessage: null,
      });
      /** Le dernier pas de ce chargement-ci : à son arrêt, il dit où il en était. */
      let latest: SetCardsProgress | undefined;
      try {
        const { cards, fetchedAt, source } = await loadSetCards(setCode, {
          // Des cartes sur l'appareil : montrées en attendant de les savoir à jour, ou que les
          // fraîches arrivent.
          onDeviceCards: (device) => {
            update({
              status: 'ready',
              cards: device.cards,
              incomplete: false,
              fetchedAt: device.fetchedAt,
              source: 'cache',
              refreshing: true,
              errorMessage: null,
            });
          },
          // Un téléchargement : où il en est, et les cartes des pages déjà reçues.
          onProgress: ({ progress, cards: received }) => {
            latest = progress;
            get().noteDownload(setCode, progress);
            const shown = get().bySet[setCode];
            // Rien à remettre : l'appareil a ses cartes, complètes, et elles restent ; ou le
            // téléchargement est fini, et le résultat suit.
            if (!received || progress.state === 'done' || shown?.status !== 'loading') return;
            // Jamais moins de cartes qu'à l'écran : après un nouvel essai reparti de la
            // première page, celles d'avant restent jusqu'à ce qu'il les ait rattrapées.
            if (received.length === 0 || received.length < shown.cards.length) return;
            // Ni moins de cartes en français : reparti de la première page après un arrêt
            // pendant les françaises, le nouvel essai a d'abord toutes les cartes en anglais.
            // Celles déjà passées en français le restent, jusqu'à ce qu'il les ait rattrapées.
            if (frenchCount(received) < frenchCount(shown.cards)) return;
            update({ ...shown, cards: received, incomplete: true });
          },
        });
        // Servies par le cache après un arrêt en route (un autre écran a fini le
        // téléchargement entre-temps) : l'avancement de l'arrêt n'a plus lieu d'être.
        if (downloadOf(get(), setCode)?.state === 'stopped') {
          const code = setCode.toLowerCase();
          set((s) => ({
            downloads: Object.fromEntries(
              Object.entries(s.downloads).filter(([other]) => other !== code),
            ),
          }));
        }
        update({
          status: 'ready',
          cards,
          incomplete: false,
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
        // Arrêt en route d'un premier téléchargement : les cartes des pages reçues restent
        // affichables, et l'état dit que la liste est incomplète.
        const received = shown?.cards ?? [];
        // Où ce chargement-ci s'est arrêté : l'écran le lit dans l'entrée, pas dans `downloads`,
        // qu'un autre écran peut faire avancer entre-temps. Mais un nouvel essai reparti de la
        // première page et arrêté avant d'avoir rattrapé les cartes montrées n'en dit rien :
        // elles viennent de l'essai d'avant, et c'est son arrêt qui va avec elles. Sinon l'écran
        // annonçait « 2 cartes reçues sur 6 » devant les six cartes.
        const last = kept.length > 0 && received === kept ? current?.stopped : latest;
        update({
          status: 'error',
          cards: received,
          incomplete: received.length > 0,
          fetchedAt: null,
          source: null,
          refreshing: false,
          errorMessage: errorMessageFor(error),
          ...(last?.state === 'stopped' ? { stopped: last } : {}),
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
              incomplete: false,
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
