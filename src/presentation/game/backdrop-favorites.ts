import { isBackdropKey } from '../../domain/game/card-backdrop';

/**
 * Les cartes favorites de chaque extension pour le fond de partie : le hasard ne tire que parmi
 * elles quand on joue cette extension. Une préférence de l'appareil, comme l'apparence : elle vit
 * dans `localStorage` et ne garde que des clés de cartes (« spm/123 »).
 */
export type BackdropFavorites = Readonly<Record<string, readonly string[]>>;

const KEY = 'compagnon-cards.partie.favorites';
const SCHEMA_VERSION = 1;
const SET_CODE = /^[a-z0-9]{2,8}$/;
/** Au plus autant de favorites par extension. */
export const MAX_FAVORITES = 100;

/** Relit les favoris enregistrés ; une valeur absente, abîmée ou d'un autre format n'en donne aucun. */
export function parseFavorites(raw: string | null): BackdropFavorites {
  if (raw === null) return {};
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; parExtension?: unknown };
    const sets = value.parExtension;
    if (value.schemaVersion !== SCHEMA_VERSION || typeof sets !== 'object' || sets === null) {
      return {};
    }
    const favorites: Record<string, string[]> = {};
    for (const [set, list] of Object.entries(sets)) {
      if (!SET_CODE.test(set) || !Array.isArray(list)) continue;
      const valid = list.filter((k): k is string => typeof k === 'string' && isBackdropKey(k));
      const unique = [...new Set(valid)].slice(0, MAX_FAVORITES);
      if (unique.length > 0) favorites[set] = unique;
    }
    return favorites;
  } catch {
    return {};
  }
}

/** Ajoute ou retire une carte des favoris d'une extension (au plus MAX_FAVORITES). */
export function toggleFavorite(
  favorites: BackdropFavorites,
  set: string,
  key: string,
): BackdropFavorites {
  const current = favorites[set] ?? [];
  const next = current.includes(key)
    ? current.filter((k) => k !== key)
    : [...current, key].slice(-MAX_FAVORITES);
  const copy: Record<string, readonly string[]> = { ...favorites };
  if (next.length > 0) copy[set] = next;
  else Reflect.deleteProperty(copy, set);
  return copy;
}

export function loadFavorites(): BackdropFavorites {
  try {
    return parseFavorites(localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

export function storeFavorites(favorites: BackdropFavorites): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, parExtension: favorites }),
    );
  } catch {
    // Stockage plein ou refusé : les favoris valent pour cette visite seulement.
  }
}
