/**
 * Les cartes favorites de chaque extension pour le fond de partie : le hasard ne tire que parmi
 * elles quand on joue cette extension. Une préférence de l'appareil, comme l'apparence : elle vit
 * dans `localStorage` et ne garde que des identifiants de cartes.
 */
export type BackdropFavorites = Readonly<Record<string, readonly string[]>>;

const KEY = 'compagnon-cards.fonds-favoris';
const SET_CODE = /^[a-z0-9]{2,8}$/;
const CARD_ID = /^[\w-]{1,64}$/;

/** Relit les favoris enregistrés ; une valeur absente ou abîmée n'en donne aucun. */
export function parseFavorites(raw: string | null): BackdropFavorites {
  if (raw === null) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    const favorites: Record<string, string[]> = {};
    for (const [set, ids] of Object.entries(value)) {
      if (!SET_CODE.test(set) || !Array.isArray(ids)) continue;
      const valid = [
        ...new Set(ids.filter((id): id is string => typeof id === 'string' && CARD_ID.test(id))),
      ];
      if (valid.length > 0) favorites[set] = valid;
    }
    return favorites;
  } catch {
    return {};
  }
}

/** Ajoute ou retire une carte des favoris d'une extension. */
export function toggleFavorite(
  favorites: BackdropFavorites,
  set: string,
  cardId: string,
): BackdropFavorites {
  const current = favorites[set] ?? [];
  const next = current.includes(cardId)
    ? current.filter((id) => id !== cardId)
    : [...current, cardId];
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
    localStorage.setItem(KEY, JSON.stringify(favorites));
  } catch {
    // Stockage plein ou refusé : les favoris valent pour cette visite seulement.
  }
}
