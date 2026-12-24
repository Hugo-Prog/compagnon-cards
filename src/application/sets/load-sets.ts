import type { SetInfo } from '../../domain/sets/set-info';
import { availableSets } from '../../domain/sets/unavailable-sets';
import type { Clock } from '../ports/clock';
import type { SetCache } from '../ports/set-cache';
import type { SetCatalog } from '../ports/set-catalog';
import { cacheFirst, DEFAULT_MAX_AGE_MS, type DataSource } from '../shared/cache-first';

/** Durée de validité de la liste en cache : 7 jours. */
export const SETS_MAX_AGE_MS = DEFAULT_MAX_AGE_MS;

/** Origine de la liste renvoyée (voir `DataSource`). */
export type SetsSource = DataSource;

export interface LoadSetsResult {
  sets: SetInfo[];
  fetchedAt: Date;
  source: SetsSource;
}

export interface LoadSetsDependencies {
  catalog: SetCatalog;
  cache: SetCache;
  clock: Clock;
  maxAgeMs?: number;
}

export type LoadSets = () => Promise<LoadSetsResult>;

/** Une liste sans aucune extension : une réponse en panne, jamais l'état réel du catalogue. */
class EmptySetListError extends Error {
  constructor() {
    super("La liste des extensions reçue n'en contient aucune");
    this.name = 'EmptySetListError';
  }
}

/**
 * Cas d'usage « charger la liste des extensions », en cache d'abord. Les extensions que l'appli
 * ne propose pas (`availableSets`) sont retirées de la liste rendue, quelle que soit son
 * origine : aucun écran ne les montre ni ne les offre au choix. Le cache, lui, garde la liste
 * telle que la source la donne.
 *
 * Une liste reçue vide compte comme un chargement échoué : elle ne remplace pas la liste gardée,
 * et sans liste gardée l'écran propose de réessayer. Une liste vide déjà en cache est redemandée.
 */
export function createLoadSets({
  catalog,
  cache,
  clock,
  maxAgeMs = SETS_MAX_AGE_MS,
}: LoadSetsDependencies): LoadSets {
  return async () => {
    const { data, fetchedAt, source } = await cacheFirst({
      read: async () => {
        const entry = await cache.read();
        if (!entry || entry.sets.length === 0) return null;
        return { data: entry.sets, fetchedAt: entry.fetchedAt };
      },
      write: ({ data, fetchedAt }) => cache.write({ sets: data, fetchedAt }),
      fetch: async () => {
        const sets = await catalog.fetchAll();
        if (sets.length === 0) throw new EmptySetListError();
        return sets;
      },
      clock,
      maxAgeMs,
    });
    return { sets: availableSets(data), fetchedAt, source };
  };
}
