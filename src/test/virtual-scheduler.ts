import type { Scheduler } from '../infrastructure/scryfall/scheduler';

/** Horloge virtuelle : `sleep` avance le temps immédiatement, sans attendre vraiment. */
export function virtualScheduler(start = 0): Scheduler & { sleeps: number[] } {
  let time = start;
  return {
    sleeps: [],
    now: () => time,
    sleep(ms) {
      this.sleeps.push(ms);
      time += ms;
      return Promise.resolve();
    },
  };
}
