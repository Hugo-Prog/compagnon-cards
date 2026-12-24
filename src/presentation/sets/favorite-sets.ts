import { useSyncExternalStore } from 'react';

/*
 * Les extensions favorites : celles dont on a touché l'étoile dans l'écran Extensions, et que
 * montre son onglet « Favorites ». Une préférence de l'appareil, comme l'apparence : elle vit
 * dans `localStorage` et ne garde que des codes d'extension (« spm »).
 *
 * À ne pas confondre avec les cartes étoilées d'une extension (`backdrop-favorites.ts`), qui
 * choisissent ses illustrations.
 */

export const FAVORITE_SETS_KEY = 'compagnon-cards.extensions.favorites';
const SCHEMA_VERSION = 1;
const SET_CODE = /^[a-z0-9]{2,8}$/;
/** Plus qu'il n'existe d'extensions : de quoi borner une valeur abîmée. */
const MAX_FAVORITE_SETS = 5000;

const NONE: readonly string[] = [];

/** Relit les favorites gardées ; une valeur absente, abîmée ou d'un autre format n'en donne aucune. */
export function parseFavoriteSets(raw: string | null): readonly string[] {
  if (raw === null) return NONE;
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; codes?: unknown } | null;
    if (value?.schemaVersion !== SCHEMA_VERSION || !Array.isArray(value.codes)) return NONE;
    const codes = value.codes.filter((c): c is string => typeof c === 'string' && SET_CODE.test(c));
    return [...new Set(codes)].slice(0, MAX_FAVORITE_SETS);
  } catch {
    return NONE;
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** La dernière valeur lue, gardée tant que le texte enregistré ne change pas (même référence). */
let cache: { raw: string | null; codes: readonly string[] } = { raw: null, codes: NONE };
/** Les favorites qui n'ont pas pu être écrites (stockage plein ou refusé) : pour cette visite. */
let unsaved: readonly string[] | null = null;

/** Les codes des extensions favorites, dans l'ordre où elles ont été étoilées. */
export function loadFavoriteSets(): readonly string[] {
  if (unsaved) return unsaved;
  const raw = storage()?.getItem(FAVORITE_SETS_KEY) ?? null;
  if (raw !== cache.raw) cache = { raw, codes: parseFavoriteSets(raw) };
  return cache.codes;
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Un autre onglet du navigateur a changé les favorites : cet onglet suit.
  const onStorage = (event: StorageEvent) => {
    if (event.key === FAVORITE_SETS_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Met une extension dans les favorites, ou l'en retire. Elle repart de ce qui est gardé. */
export function toggleFavoriteSet(code: string): void {
  const current = loadFavoriteSets();
  const codes = current.includes(code) ? current.filter((c) => c !== code) : [...current, code];
  const raw = JSON.stringify({ schemaVersion: SCHEMA_VERSION, codes });
  let saved = false;
  try {
    const target = storage();
    target?.setItem(FAVORITE_SETS_KEY, raw);
    saved = target !== null;
  } catch {
    // Stockage plein ou refusé : le choix vaut pour cette visite.
  }
  if (saved) cache = { raw, codes };
  unsaved = saved ? null : codes;
  for (const listener of listeners) listener();
}

/** Les codes des extensions favorites ; l'écran suit leurs changements. */
export function useFavoriteSets(): readonly string[] {
  return useSyncExternalStore(subscribe, loadFavoriteSets, loadFavoriteSets);
}
