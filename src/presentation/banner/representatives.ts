import { useSyncExternalStore } from 'react';
import { isBackdropKey } from '../../domain/game/card-backdrop';

/*
 * Les cartes représentatives que la personne a choisies, extension par extension, dans la
 * galerie (mode « choisir les représentatives »). Elles passent avant la liste de la fiche de
 * l'extension. Une préférence de l'appareil : elle vit dans `localStorage` et ne garde que des
 * clés de cartes (« hob/271 »).
 */

export type RepresentativeChoices = Readonly<Record<string, readonly string[]>>;

const KEY = 'compagnon-cards.representatives';
const SCHEMA_VERSION = 1;
const SET_CODE = /^[a-z0-9]{2,8}$/;
/** Au plus autant de cartes représentatives par extension. */
export const MAX_REPRESENTATIVES = 40;

export function parseRepresentatives(raw: string | null): RepresentativeChoices {
  if (raw === null) return {};
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; sets?: unknown };
    if (value.schemaVersion !== SCHEMA_VERSION || typeof value.sets !== 'object') return {};
    const choices: Record<string, string[]> = {};
    for (const [code, keys] of Object.entries(value.sets as Record<string, unknown>)) {
      if (!SET_CODE.test(code) || !Array.isArray(keys)) continue;
      const valid = keys.filter((k): k is string => typeof k === 'string' && isBackdropKey(k));
      const unique = [...new Set(valid)].slice(0, MAX_REPRESENTATIVES);
      if (unique.length > 0) choices[code] = unique;
    }
    return choices;
  } catch {
    return {};
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

let current: RepresentativeChoices = parseRepresentatives(storage()?.getItem(KEY) ?? null);
const listeners = new Set<() => void>();

/** Relit les choix gardés (les tests vident `localStorage` entre deux affichages). */
export function reloadRepresentatives(): void {
  current = parseRepresentatives(storage()?.getItem(KEY) ?? null);
  for (const listener of listeners) listener();
}

/** Ajoute ou retire une carte des représentatives d'une extension. */
export function toggleRepresentative(code: string, key: string): void {
  const list = current[code] ?? [];
  const next = list.includes(key)
    ? list.filter((k) => k !== key)
    : [...list, key].slice(0, MAX_REPRESENTATIVES);
  const all = { ...current };
  if (next.length > 0) all[code] = next;
  else Reflect.deleteProperty(all, code);
  current = all;
  try {
    storage()?.setItem(KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, sets: all }));
  } catch {
    // Stockage plein : le choix vaut pour cette visite.
  }
  for (const listener of listeners) listener();
}

const NONE: readonly string[] = [];

/** Les représentatives choisies pour une extension ; l'écran suit leurs changements. */
export function useRepresentatives(code: string): readonly string[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current[code] ?? NONE,
  );
}

/** Les représentatives choisies de toutes les extensions (écrans qui en montrent plusieurs). */
export function useAllRepresentatives(): RepresentativeChoices {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
