import type { Card } from '../../domain/cards/card';
import type { CardStore } from '../ports/card-store';

export type ReadDeviceCards = (setCode: string) => Promise<Card[] | null>;

/**
 * Cas d'usage « lire les cartes d'une extension telles qu'elles sont sur l'appareil » : le cache
 * local, quel que soit son âge, bonus compris. Il ne télécharge jamais rien et ne renouvelle pas
 * un cache périmé : c'est la lecture des écrans qui ne font que résumer une extension (le nombre
 * de ses mots dans les Réglages), sans l'ouvrir. `null` quand l'extension n'a pas ses cartes sur
 * l'appareil, ou que le cache ne se lit pas.
 */
export function createReadDeviceCards({ store }: { store: CardStore }): ReadDeviceCards {
  return async (setCode) => {
    const entry = await store.read(setCode.toLowerCase()).catch(() => null);
    return entry ? entry.cards : null;
  };
}
