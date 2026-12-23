import { realScheduler, type Scheduler } from './scheduler';

/**
 * Écart minimal entre deux départs de requête pour la plupart des méthodes de l'API :
 * 100 ms, soit 10 requêtes par seconde au plus.
 * Source : https://scryfall.com/docs/api/rate-limits (lue le 22 décembre 2026).
 */
export const SCRYFALL_MIN_INTERVAL_MS = 100;

/**
 * Écart minimal avant une recherche de cartes : 600 ms. Scryfall impose au plus 2 requêtes
 * par seconde (500 ms) à `/cards/search`, `/cards/named`, `/cards/random` et
 * `/cards/collection`. Les 100 ms de plus sont une marge : l'écart est mesuré au départ des
 * requêtes, et le réseau peut en rapprocher deux à l'arrivée chez Scryfall.
 */
export const SCRYFALL_SEARCH_INTERVAL_MS = 600;

/**
 * Durée maximale d'une pause : 10 minutes. Au-delà, un délai mal lu ou mal enregistré
 * bloquerait l'appli sans fin (et `setTimeout` déborde après 24,8 jours).
 */
export const MAX_PAUSE_MS = 10 * 60_000;

/**
 * Mémoire de la fin de la pause, hors de la page : elle survit à un rechargement et vaut
 * pour tous les onglets (`localStorage` dans le navigateur).
 */
export interface PauseStore {
  /** Instant de fin de la pause, en millisecondes depuis 1970 ; null s'il n'y en a pas. */
  read(): number | null;
  write(until: number): void;
}

/** La file est suspendue : la tâche est refusée sans avoir été lancée. */
export class QueuePausedError extends Error {
  /** Temps qui reste avant la fin de la pause, en millisecondes. */
  readonly remainingMs: number;

  constructor(remainingMs: number) {
    super(`File suspendue pendant encore ${String(Math.ceil(remainingMs / 1_000))} secondes`);
    this.name = 'QueuePausedError';
    this.remainingMs = remainingMs;
  }
}

/**
 * File d'attente des requêtes : une seule à la fois, et au moins `minIntervalMs` entre
 * deux départs (une tâche peut demander un écart plus long). Une tâche en échec ne bloque
 * pas les suivantes.
 *
 * La file peut être suspendue : jusqu'à la fin de la pause, aucune tâche ne part, et celles
 * qui se présentent ou attendent déjà sont refusées tout de suite (`QueuePausedError`),
 * sans attendre. L'appelant peut ainsi servir son cache ou prévenir le joueur aussitôt.
 */
export class RequestQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private lastStart = Number.NEGATIVE_INFINITY;
  private pausedUntil = Number.NEGATIVE_INFINITY;
  private readonly minIntervalMs: number;
  private readonly scheduler: Scheduler;
  private readonly pauseStore: PauseStore | undefined;

  constructor(
    minIntervalMs = SCRYFALL_MIN_INTERVAL_MS,
    scheduler: Scheduler = realScheduler,
    pauseStore?: PauseStore,
  ) {
    this.minIntervalMs = minIntervalMs;
    this.scheduler = scheduler;
    this.pauseStore = pauseStore;
  }

  /**
   * Ajoute une tâche à la file ; la promesse renvoyée suit le résultat de la tâche.
   * `minIntervalMs` : écart à respecter depuis le départ précédent, quel qu'il soit
   * (par défaut, celui de la file). Deux tâches qui demandent 600 ms sont donc toujours
   * séparées d'au moins 600 ms, même si une autre tâche passe entre elles.
   */
  enqueue<T>(task: () => Promise<T>, minIntervalMs = this.minIntervalMs): Promise<T> {
    // File suspendue : refus immédiat, sans attendre son tour.
    const remaining = this.pauseRemainingMs();
    if (remaining > 0) {
      return Promise.reject(new QueuePausedError(remaining));
    }
    const refuseIfPaused = () => {
      const paused = this.pauseRemainingMs();
      if (paused > 0) throw new QueuePausedError(paused);
    };
    const run = async (): Promise<T> => {
      refuseIfPaused();
      // L'attente est calculée une seule fois et ne dépasse jamais l'écart demandé : si
      // l'horloge de l'appareil recule ou n'avance plus (mise à l'heure, réglage à la main),
      // une requête n'est pas retenue plus longtemps que cet écart.
      const wait = Math.min(this.lastStart + minIntervalMs - this.scheduler.now(), minIntervalMs);
      if (wait > 0) {
        await this.scheduler.sleep(wait);
        // Une pause a pu être demandée pendant l'attente (par la tâche précédente, ou par un
        // autre onglet) : elle fait alors refuser cette tâche.
        refuseIfPaused();
      }
      this.lastStart = this.scheduler.now();
      return task();
    };
    const result = this.tail.then(run, run);
    // La file continue même si la tâche échoue.
    this.tail = result.catch(() => undefined);
    return result;
  }

  /**
   * Suspend toute la file : aucun départ pendant `ms` millisecondes à partir de maintenant
   * (10 minutes au plus). Une pause plus longue déjà en cours est gardée.
   */
  pause(ms: number): void {
    const now = this.scheduler.now();
    const until = now + Math.min(Math.max(ms, 0), MAX_PAUSE_MS);
    if (until <= now + this.pauseRemainingMs()) return;
    this.pausedUntil = until;
    try {
      this.pauseStore?.write(until);
    } catch {
      // Mémoire indisponible (navigation privée, quota) : la pause vaut au moins pour cette page.
    }
  }

  /** Temps qui reste avant la fin de la pause, en millisecondes ; 0 si la file n'est pas suspendue. */
  pauseRemainingMs(): number {
    const now = this.scheduler.now();
    // Relue à chaque fois : un autre onglet a pu recevoir le 429.
    const until = Math.max(this.pausedUntil, this.storedPause());
    // Plafonnée : une valeur aberrante (horloge changée, donnée abîmée) ne bloque pas sans fin.
    return Math.max(0, Math.min(until - now, MAX_PAUSE_MS));
  }

  private storedPause(): number {
    try {
      return this.pauseStore?.read() ?? Number.NEGATIVE_INFINITY;
    } catch {
      return Number.NEGATIVE_INFINITY;
    }
  }
}
