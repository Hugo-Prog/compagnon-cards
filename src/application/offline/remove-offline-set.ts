import { offlineImagesOf } from '../../domain/offline/offline-set';
import type { CardStore } from '../ports/card-store';
import type { ImageCache } from '../ports/image-cache';
import type { OfflineSetStore } from '../ports/offline-set-store';
import type { RemoveUnusedImages } from './remove-unused-images';

export type RemoveOfflineSet = (setCode: string) => Promise<void>;

/**
 * Cas d'usage « ne plus garder une extension hors ligne » : supprime ses images.
 * Les données des cartes, légères, restent dans le cache habituel (7 jours).
 */
export function createRemoveOfflineSet(deps: {
  cardStore: CardStore;
  images: ImageCache;
  offlineSets: OfflineSetStore;
  /**
   * Appelé ensuite : supprime aussi les images qui ne servent plus à aucune carte (celles
   * d'un ancien format, que les cartes en cache ne désignent plus). Un échec ici ne bloque rien.
   */
  removeUnusedImages?: RemoveUnusedImages;
}): RemoveOfflineSet {
  return async (setCode) => {
    const code = setCode.toLowerCase();
    const entry = await deps.cardStore.read(code);
    if (entry) {
      await deps.images.remove(offlineImagesOf(entry.cards).map((i) => i.url));
    }
    await deps.offlineSets.remove(code);
    await deps.removeUnusedImages?.().catch(() => undefined);
  };
}
