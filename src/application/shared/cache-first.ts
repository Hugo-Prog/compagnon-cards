import type { Clock } from '../ports/clock';

/** Durée de validité par défaut des données en cache : 7 jours (Scryfall demande au moins 24 h). */
export const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Origine des données renvoyées :
 * - « cache » : cache encore valide, aucun appel réseau ;
 * - « network » : données fraîchement téléchargées ;
 * - « stale-cache » : réseau en échec, on sert un cache périmé.
 */
export type DataSource = 'cache' | 'network' | 'stale-cache';

export interface Cached<T> {
  data: T;
  fetchedAt: Date;
}

export interface CacheFirstResult<T> extends Cached<T> {
  source: DataSource;
}

export interface CacheFirstOptions<T> {
  read: () => Promise<Cached<T> | null>;
  write: (entry: Cached<T>) => Promise<void>;
  fetch: () => Promise<T>;
  clock: Clock;
  maxAgeMs?: number;
  /**
   * Appelé quand un cache périmé existe, juste avant le téléchargement : l'appelant peut le
   * montrer en attendant les données fraîches. Facultatif : il ne change ni ce qui est
   * téléchargé, ni ce qui est enregistré, ni le résultat.
   */
  onStale?: ((cached: Cached<T>) => void) | undefined;
}

/** Vrai tant que des données datées de `fetchedAt` sont encore valides à l'instant `now`. */
export function isFresh(
  fetchedAt: Date,
  now: Date,
  maxAgeMs: number = DEFAULT_MAX_AGE_MS,
): boolean {
  return now.getTime() - fetchedAt.getTime() < maxAgeMs;
}

/**
 * Politique « cache d'abord », commune à toutes les données Scryfall.
 * Cache valide : servi sans appel réseau. Sinon, téléchargement puis enregistrement.
 * Réseau en échec : repli sur le cache périmé s'il existe, sinon l'erreur remonte.
 * Un cache illisible ou impossible à écrire (navigation privée, quota…) ne bloque rien.
 *
 * Le résultat n'arrive qu'une fois le téléchargement fini (ou échoué) : qui a besoin de données
 * à jour les attend. Qui préfère montrer tout de suite ce qu'il a donne `onStale` : le cache
 * périmé lui est remis avant le téléchargement, et le résultat le remplace ensuite.
 */
export async function cacheFirst<T>({
  read,
  write,
  fetch,
  clock,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
  onStale,
}: CacheFirstOptions<T>): Promise<CacheFirstResult<T>> {
  const cached = await read().catch(() => null);
  const now = clock.now();

  if (cached && isFresh(cached.fetchedAt, now, maxAgeMs)) {
    return { ...cached, source: 'cache' };
  }
  if (cached) onStale?.(cached);

  try {
    const entry = { data: await fetch(), fetchedAt: now };
    await write(entry).catch(() => undefined);
    return { ...entry, source: 'network' };
  } catch (error) {
    if (cached) {
      return { ...cached, source: 'stale-cache' };
    }
    throw error;
  }
}
