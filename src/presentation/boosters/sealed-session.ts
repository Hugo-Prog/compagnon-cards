import type { SealedOpening } from '../../application/boosters/open-sealed';

/*
 * Ce que l'écran d'ouverture garde le temps de la visite, par lot simulé : l'ouverture calculée
 * en commençant le scellé (pour ne pas la recalculer en arrivant sur l'écran) et les boosters
 * déjà ouverts (pour les retrouver en revenant du lot). Rien n'est enregistré : les cartes sont
 * déjà dans le lot, et la graine du lot permet de tout rejouer.
 */

/** Au plus autant de scellés gardés en mémoire (les plus anciens sont oubliés). */
const MAX_KEPT = 4;

const openings = new Map<string, SealedOpening>();
const opened = new Map<string, ReadonlySet<number>>();

/** Oublie les plus anciennes entrées d'une table, au-delà de `MAX_KEPT`. */
function trim<T>(table: Map<string, T>): void {
  for (const key of table.keys()) {
    if (table.size <= MAX_KEPT) return;
    table.delete(key);
  }
}

/** Garde l'ouverture d'un scellé qui commence, pour l'écran d'ouverture. */
export function rememberOpening(poolId: string, opening: SealedOpening): void {
  openings.delete(poolId);
  openings.set(poolId, opening);
  trim(openings);
}

/** L'ouverture gardée pour ce lot, s'il y en a une. */
export function rememberedOpening(poolId: string): SealedOpening | undefined {
  return openings.get(poolId);
}

/** Les boosters déjà ouverts de ce lot pendant la visite (numéros à partir de 0). */
export function openedBoosters(poolId: string): ReadonlySet<number> {
  return opened.get(poolId) ?? new Set();
}

/** Retient qu'un booster de ce lot a été ouvert ; rend la nouvelle liste. */
export function markOpened(poolId: string, index: number): ReadonlySet<number> {
  const next = new Set(openedBoosters(poolId)).add(index);
  opened.delete(poolId);
  opened.set(poolId, next);
  trim(opened);
  return next;
}

/** Oublie les boosters ouverts de ce lot : on rejoue la même ouverture depuis le début. */
export function forgetOpened(poolId: string): void {
  opened.delete(poolId);
}

/** Oublie tout (pour les tests). */
export function forgetSealedSessions(): void {
  openings.clear();
  opened.clear();
}
