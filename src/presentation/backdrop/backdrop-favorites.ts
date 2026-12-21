import { useSyncExternalStore } from 'react';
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

/*
 * Les favorites vivantes, partagées par tous les écrans : la Partie (le fond des joueurs) et le
 * bandeau d'une extension (« Mes favorites »), qu'on les étoile dans la galerie de l'extension
 * ou dans celle de la Partie. Une seule liste d'étoiles par extension.
 */

/** Ancienne liste des représentatives choisies dans la galerie, fondue dans les favorites. */
const LEGACY_REPRESENTATIVES = 'compagnon-cards.representatives';

/** Reprend une fois les représentatives choisies avant que les deux listes ne fassent qu'une. */
function withLegacyRepresentatives(favorites: BackdropFavorites): BackdropFavorites {
  try {
    const raw = localStorage.getItem(LEGACY_REPRESENTATIVES);
    if (raw === null) return favorites;
    const value = JSON.parse(raw) as { schemaVersion?: unknown; sets?: unknown };
    const legacy = parseFavorites(
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, parExtension: value.sets ?? {} }),
    );
    const merged: Record<string, readonly string[]> = { ...favorites };
    for (const [set, keys] of Object.entries(legacy)) {
      merged[set] = [...new Set([...(merged[set] ?? []), ...keys])].slice(-MAX_FAVORITES);
    }
    storeFavorites(merged);
    localStorage.removeItem(LEGACY_REPRESENTATIVES);
    return merged;
  } catch {
    return favorites;
  }
}

let live: BackdropFavorites | null = null;
const listeners = new Set<() => void>();
const NONE: readonly string[] = [];

function snapshot(): BackdropFavorites {
  live ??= withLegacyRepresentatives(loadFavorites());
  return live;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Étoile ou retire une carte des favorites de son extension, partout à la fois. */
export function toggleFavoriteCard(set: string, key: string): void {
  live = toggleFavorite(snapshot(), set, key);
  storeFavorites(live);
  for (const listener of listeners) listener();
}

/** Relit les favorites gardées (les tests vident `localStorage`). */
export function reloadFavorites(): void {
  live = null;
  for (const listener of listeners) listener();
}

/** Les favorites de toutes les extensions ; l'écran suit leurs changements. */
export function useFavorites(): BackdropFavorites {
  return useSyncExternalStore(subscribe, snapshot);
}

/** Les favorites d'une extension. */
export function useSetFavorites(set: string): readonly string[] {
  return useSyncExternalStore(subscribe, () => snapshot()[set] ?? NONE);
}
