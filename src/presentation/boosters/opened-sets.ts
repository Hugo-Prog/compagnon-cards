/**
 * Les extensions dont un booster simulé a déjà été ouvert sur cet appareil. Le tout premier
 * booster ouvert dans une extension montre son ouverture signature (voir `sealedPlan`). Un
 * simple drapeau d'appareil : il vit dans `localStorage`, comme l'apparence, et ne garde que
 * des codes d'extension.
 */

const KEY = 'compagnon-cards.boosters-ouverts';
const SCHEMA_VERSION = 1;
const SET_CODE = /^[a-z0-9]{2,8}$/;

/** Relit la liste gardée ; une valeur absente, abîmée ou d'un autre format n'en donne aucune. */
export function parseOpenedSets(raw: string | null): ReadonlySet<string> {
  if (raw === null) return new Set();
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; sets?: unknown };
    if (value.schemaVersion !== SCHEMA_VERSION || !Array.isArray(value.sets)) return new Set();
    return new Set(
      value.sets.filter((c): c is string => typeof c === 'string' && SET_CODE.test(c)),
    );
  } catch {
    return new Set();
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Vrai si un booster de cette extension a déjà été ouvert sur cet appareil. */
export function hasOpenedBooster(setCode: string): boolean {
  return parseOpenedSets(storage()?.getItem(KEY) ?? null).has(setCode.toLowerCase());
}

/** Retient qu'un booster de cette extension a été ouvert sur cet appareil. */
export function markBoosterOpened(setCode: string): void {
  const code = setCode.toLowerCase();
  if (!SET_CODE.test(code)) return;
  const sets = parseOpenedSets(storage()?.getItem(KEY) ?? null);
  if (sets.has(code)) return;
  try {
    storage()?.setItem(
      KEY,
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, sets: [...sets, code].sort() }),
    );
  } catch {
    // Stockage plein ou refusé : le drapeau vaut pour cette visite seulement.
  }
}
