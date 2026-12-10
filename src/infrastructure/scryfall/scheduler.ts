/** Mesure du temps et attente, remplaçables dans les tests par une horloge virtuelle. */
export interface Scheduler {
  /** Instant courant en millisecondes. */
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const realScheduler: Scheduler = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    }),
};
