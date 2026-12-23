import { offlineImagesOf } from '../../domain/offline/offline-set';
import type { CardStore } from '../ports/card-store';
import type { ImageCache } from '../ports/image-cache';

export type RemoveUnusedImages = () => Promise<void>;

/** Adresse sous sa forme normale, celle sous laquelle le cache la range ; null si elle est illisible. */
function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/**
 * Cas d'usage « oublier les images qui ne servent plus » : parmi les images de cartes gardées
 * hors ligne, supprime celles qu'aucune carte en cache n'affiche plus. C'est le cas de toutes
 * les images JPEG d'une extension une fois ses cartes rechargées avec leurs images WebP.
 *
 * Le tri se fait par balayage du cache, pas à partir d'une liste d'anciennes cartes : une image
 * orpheline est retrouvée quelle que soit la façon dont elle l'est devenue.
 *
 * Par prudence :
 * - seules les images servies depuis la même origine que celles des cartes en cache sont
 *   concernées : les icônes de mana, servies d'ailleurs, ne sont jamais touchées, et sans
 *   aucune carte en cache rien n'est supprimé ;
 * - toute image d'une carte en cache est gardée, que son extension soit gardée hors ligne ou
 *   non : un téléchargement interrompu peut reprendre, et une extension dont les cartes ne
 *   sont pas encore rechargées garde ses images JPEG.
 */
export function createRemoveUnusedImages(deps: {
  cardStore: CardStore;
  images: ImageCache;
}): RemoveUnusedImages {
  return async () => {
    const used = offlineImagesOf(await deps.cardStore.readAll()).flatMap((image) => {
      const url = parse(image.url);
      return url ? [url] : [];
    });
    const usedUrls = new Set(used.map((url) => url.href));
    const cardOrigins = new Set(used.map((url) => url.origin));
    const unused = (await deps.images.keys()).filter((key) => {
      const url = parse(key);
      return url !== null && cardOrigins.has(url.origin) && !usedUrls.has(url.href);
    });
    if (unused.length > 0) {
      await deps.images.remove(unused);
    }
  };
}
