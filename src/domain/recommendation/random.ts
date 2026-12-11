/**
 * Hasard piloté par une graine : la même graine donne toujours la même suite de nombres,
 * pour qu'une simulation (ou une ouverture de boosters) se rejoue à l'identique.
 * Générateur « mulberry32 » (algorithme public, très court), réécrit ici.
 */

/** Fonction qui renvoie un nombre dans [0, 1[, comme Math.random. */
export type Random = () => number;

/** Transforme un texte en entier 32 bits (FNV-1a), pour servir de graine. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Générateur à graine. */
export function seededRandom(seed: string | number): Random {
  let state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Copie mélangée (Fisher-Yates), sans toucher au tableau d'origine. */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i] as T;
    result[i] = result[j] as T;
    result[j] = a;
  }
  return result;
}
