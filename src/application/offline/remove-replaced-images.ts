import type { Card } from '../../domain/cards/card';
import { offlineImagesOf } from '../../domain/offline/offline-set';
import type { ImageCache } from '../ports/image-cache';

export type RemoveReplacedImages = (
  previous: readonly Card[],
  next: readonly Card[],
) => Promise<void>;

/**
 * Cas d'usage « oublier les images remplacées » : quand les cartes d'une extension viennent
 * d'être rechargées, une image gardée hors ligne dont l'adresse a changé n'est plus affichée
 * par aucun écran. Elle est supprimée, pour ne pas occuper l'appareil pour rien. C'est le cas
 * de toutes les images JPEG au passage aux images WebP.
 *
 * Par prudence, seules les cartes revenues avec leurs images sont concernées : si le
 * rechargement revenait vide, incomplet ou sans images, rien de ce qui est gardé ne serait
 * supprimé.
 */
export function createRemoveReplacedImages(deps: { images: ImageCache }): RemoveReplacedImages {
  return async (previous, next) => {
    const withImages = new Set(
      next.filter((card) => offlineImagesOf([card]).length > 0).map((card) => card.id),
    );
    const current = new Set(offlineImagesOf(next).map((image) => image.url));
    const replaced = offlineImagesOf(previous.filter((card) => withImages.has(card.id)))
      .map((image) => image.url)
      .filter((url) => !current.has(url));
    if (replaced.length > 0) {
      await deps.images.remove(replaced);
    }
  };
}
