import { realScheduler, type Scheduler } from './scheduler';

/**
 * Écart minimal entre deux départs de requête : 100 ms, soit 10 requêtes par seconde
 * au plus, comme le demande Scryfall (50 à 100 ms entre deux appels).
 */
export const SCRYFALL_MIN_INTERVAL_MS = 100;

/**
 * File d'attente des requêtes : une seule à la fois, et au moins `minIntervalMs`
 * entre deux départs. Une tâche en échec ne bloque pas les suivantes.
 */
export class RequestQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private lastStart = Number.NEGATIVE_INFINITY;
  private readonly minIntervalMs: number;
  private readonly scheduler: Scheduler;

  constructor(minIntervalMs = SCRYFALL_MIN_INTERVAL_MS, scheduler: Scheduler = realScheduler) {
    this.minIntervalMs = minIntervalMs;
    this.scheduler = scheduler;
  }

  /** Ajoute une tâche à la file ; la promesse renvoyée suit le résultat de la tâche. */
  enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const wait = this.lastStart + this.minIntervalMs - this.scheduler.now();
      if (wait > 0) {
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
}
