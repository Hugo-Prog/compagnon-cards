import type { CardStore } from '../ports/card-store';

export type ListDeviceSets = () => Promise<string[]>;

/**
 * Cas d'usage « quelles extensions ont déjà leurs cartes sur l'appareil ? » : celles qu'on a
 * ouvertes (ou gardées hors ligne), par ordre de code. Une extension venue seulement comme
 * feuille bonus d'une autre (« Marvel Universe » avec Spider-Man) n'est pas comptée : ses cartes
 * font partie de l'extension qui l'a amenée. Rien n'est téléchargé.
 */
export function createListDeviceSets({ store }: { store: CardStore }): ListDeviceSets {
  return async () => {
    const cached = await store.list();
    const bonus = new Set(cached.flatMap((entry) => entry.bonusSets));
    return cached
      .map((entry) => entry.setCode)
      .filter((code) => !bonus.has(code))
      .sort();
  };
}
