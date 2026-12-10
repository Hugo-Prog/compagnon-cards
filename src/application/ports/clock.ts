/** Port : donne l'heure courante, pour que les tests puissent la fixer. */
export interface Clock {
  now(): Date;
}

/** Horloge réelle, sans dépendance : elle peut vivre dans l'application. */
export const systemClock: Clock = { now: () => new Date() };
