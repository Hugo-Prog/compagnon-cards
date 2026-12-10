import type { SetInfo } from '../../domain/sets/set-info';
import type { Clock } from '../ports/clock';
import type { SetCache } from '../ports/set-cache';
import type { SetCatalog } from '../ports/set-catalog';

/** Durée de validité de la liste en cache : 7 jours (Scryfall demande au moins 24 h). */
export const SETS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Origine de la liste renvoyée :
 * - « cache » : cache encore valide, aucun appel réseau ;
 * - « network » : liste fraîchement téléchargée ;
 * - « stale-cache » : réseau en échec, on sert un cache périmé.
 */
export type SetsSource = 'cache' | 'network' | 'stale-cache';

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

/**
 * Cas d'usage « charger la liste des extensions ».
 * Cache d'abord ; téléchargement si le cache manque ou a expiré ; repli sur le cache
 * périmé si le réseau échoue. Sans cache ni réseau, l'erreur remonte.
 */
export function createLoadSets({
  catalog,
  cache,
  clock,
  maxAgeMs = SETS_MAX_AGE_MS,
}: LoadSetsDependencies): LoadSets {
  return async () => {
    const cached = await readCacheSafely(cache);
    const now = clock.now();

    if (cached && now.getTime() - cached.fetchedAt.getTime() < maxAgeMs) {
      return { ...cached, source: 'cache' };
    }

    try {
      const sets = await catalog.fetchAll();
      const entry = { sets, fetchedAt: now };
      await writeCacheSafely(cache, entry);
      return { ...entry, source: 'network' };
    } catch (error) {
      if (cached) {
        return { ...cached, source: 'stale-cache' };
      }
      throw error;
    }
  };
}

/** Un cache illisible (navigation privée, quota…) ne doit pas bloquer l'appli. */
async function readCacheSafely(cache: SetCache) {
  try {
    return await cache.read();
  } catch {
    return null;
  }
}

async function writeCacheSafely(cache: SetCache, entry: Parameters<SetCache['write']>[0]) {
  try {
    await cache.write(entry);
  } catch {
    // On garde la liste téléchargée même si elle n'a pas pu être enregistrée.
  }
}
