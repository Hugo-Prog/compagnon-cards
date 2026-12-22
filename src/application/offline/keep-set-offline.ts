import {
  offlineImagesOf,
  ESTIMATED_IMAGE_BYTES,
  OFFLINE_IMAGE_FORMAT,
  type OfflineProgress,
  type OfflineSet,
} from '../../domain/offline/offline-set';
import type { LoadSetCards } from '../cards/load-set-cards';
import type { Clock } from '../ports/clock';
import type { DeviceStorage } from '../ports/device-storage';
import type { ImageCache } from '../ports/image-cache';
import type { OfflineSetStore } from '../ports/offline-set-store';
import type { LoadSymbols } from '../symbols/load-symbols';
import type { RemoveUnusedImages } from './remove-unused-images';

export interface KeepSetOfflineOptions {
  /** Permet d'annuler ; les images déjà gardées le restent, pour reprendre plus tard. */
  signal?: AbortSignal;
  onProgress?: (progress: OfflineProgress) => void;
}

export type KeepSetOffline = (
  setCode: string,
  options?: KeepSetOfflineOptions,
) => Promise<OfflineSet>;

/** Certaines images n'ont pas pu être téléchargées : relancer reprendra là où on en est. */
export class IncompleteDownloadError extends Error {
  readonly failed: number;

  constructor(failed: number) {
    super(`${String(failed)} image(s) non téléchargée(s)`);
    this.name = 'IncompleteDownloadError';
    this.failed = failed;
  }
}

export interface KeepSetOfflineDependencies {
  loadSetCards: LoadSetCards;
  loadSymbols: LoadSymbols;
  images: ImageCache;
  offlineSets: OfflineSetStore;
  storage: DeviceStorage;
  clock: Clock;
  /**
   * Appelé une fois l'extension gardée en entier : supprime les images qui ne servent plus
   * (les images JPEG qu'elle avait avant, notamment). Un échec ici ne change rien au résultat.
   */
  removeUnusedImages?: RemoveUnusedImages;
}

/**
 * Cas d'usage « garder une extension hors ligne » : ses cartes (cache d'abord), la vignette
 * et l'image de chacune, et les icônes de mana. Les images déjà gardées sont sautées :
 * relancer après une annulation ou une coupure reprend le téléchargement.
 *
 * C'est aussi lui qui remet à jour une extension gardée avant le passage aux images WebP :
 * ses nouvelles images sont téléchargées, son entrée reçoit la version courante, et alors
 * seulement ses anciennes images sont supprimées. Tant que le téléchargement n'est pas allé
 * au bout, rien de ce que l'appareil garde n'est effacé.
 */
export function createKeepSetOffline(deps: KeepSetOfflineDependencies): KeepSetOffline {
  return async (setCode, { signal, onProgress } = {}) => {
    const code = setCode.toLowerCase();
    // Le navigateur peut refuser : on continue quand même.
    await deps.storage.persist().catch(() => false);

    const { cards, outdated } = await deps.loadSetCards(code);
    if (outdated) {
      // Cartes d'un ancien format, servies faute de réseau : garder leurs images (des
      // adresses que Scryfall retire) ferait passer l'extension pour à jour à tort.
      throw new Error('Cartes à recharger avant de garder leurs images hors ligne');
    }
    const images = offlineImagesOf(cards);
    const icons = (await deps.loadSymbols().catch(() => [])).map((s) => s.svgUri);
    const total = images.length + icons.length;
    let done = 0;
    let failed = 0;
    let bytes = 0;

    const step = () => {
      done += 1;
      onProgress?.({ done, total });
    };
    const keep = async (url: string) => {
      signal?.throwIfAborted();
      try {
        return (await deps.images.find(url)) ?? (await deps.images.save(url));
      } catch {
        // Si l'annulation arrive pendant un appel, c'est elle qu'on signale.
        signal?.throwIfAborted();
        return null;
      }
    };

    onProgress?.({ done, total });
    for (const image of images) {
      const stored = await keep(image.url);
      if (stored) {
        bytes += stored.bytes ?? ESTIMATED_IMAGE_BYTES[image.kind];
      } else {
        failed += 1;
      }
      step();
    }
    // Icônes communes à toutes les extensions : une icône manquante n'empêche rien
    // (le symbole s'affiche alors en texte), et elles ne comptent pas dans la place de l'extension.
    for (const icon of icons) {
      await keep(icon);
      step();
    }

    if (failed > 0) {
      throw new IncompleteDownloadError(failed);
    }
    const entry: OfflineSet = {
      set: code,
      downloadedAt: deps.clock.now(),
      imageCount: images.length,
      bytes,
      imageFormat: OFFLINE_IMAGE_FORMAT,
    };
    await deps.offlineSets.save(entry);
    await deps.removeUnusedImages?.().catch(() => undefined);
    return entry;
  };
}
