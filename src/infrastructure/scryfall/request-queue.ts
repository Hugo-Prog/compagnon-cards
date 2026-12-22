import { realScheduler, type Scheduler } from './scheduler';

/**
 * Écart minimal entre deux départs de requête pour la plupart des méthodes de l'API :
 * 100 ms, soit 10 requêtes par seconde au plus.
 * Source : https://scryfall.com/docs/api/rate-limits (lue le 22 décembre 2026).
 */
export const SCRYFALL_MIN_INTERVAL_MS = 100;

/**
 * Écart minimal avant une recherche de cartes : 500 ms, soit 2 requêtes par seconde au plus.
 * Scryfall l'impose à `/cards/search`, `/cards/named`, `/cards/random` et `/cards/collection`.
 */
export const SCRYFALL_SEARCH_INTERVAL_MS = 500;

/**
 * File d'attente des requêtes : une seule à la fois, et au moins `minIntervalMs` entre
 * deux départs (une tâche peut demander un écart plus long). Une tâche en échec ne bloque
 * pas les suivantes. La file peut être suspendue : plus aucun départ avant la fin de la pause.
 */
export class RequestQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private lastStart = Number.NEGATIVE_INFINITY;
  private pausedUntil = Number.NEGATIVE_INFINITY;
  private readonly minIntervalMs: number;
  private readonly scheduler: Scheduler;

  constructor(minIntervalMs = SCRYFALL_MIN_INTERVAL_MS, scheduler: Scheduler = realScheduler) {
    this.minIntervalMs = minIntervalMs;
    this.scheduler = scheduler;
  }

  /**
   * Ajoute une tâche à la file ; la promesse renvoyée suit le résultat de la tâche.
   * `minIntervalMs` : écart à respecter depuis le départ précédent, quel qu'il soit
   * (par défaut, celui de la file). Deux tâches qui demandent 500 ms sont donc toujours
   * séparées d'au moins 500 ms, même si une autre tâche passe entre elles.
   */
  enqueue<T>(task: () => Promise<T>, minIntervalMs = this.minIntervalMs): Promise<T> {
    const run = async (): Promise<T> => {
      // En boucle : une pause peut avoir été demandée pendant l'attente.
      for (;;) {
        const earliest = Math.max(this.lastStart + minIntervalMs, this.pausedUntil);
        const wait = earliest - this.scheduler.now();
        if (wait <= 0) break;
        await this.scheduler.sleep(wait);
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
   * Suspend toute la file : aucun départ pendant `ms` millisecondes à partir de maintenant.
   * Une pause plus longue déjà en cours est gardée.
   */
  pause(ms: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, this.scheduler.now() + ms);
  }
}
