import type { BackgroundImageStore } from '../ports/background-image-store';

/** Au-delà, l'image est refusée : réduite par l'appli, une photo pèse quelques centaines de Ko. */
export const MAX_BACKGROUND_BYTES = 6 * 1024 * 1024;

export type SaveBackgroundResult = 'saved' | 'not-an-image' | 'too-big';

/** Cas d'usage : choisir, relire ou retirer l'image de fond d'une extension (clé : son code). */
export interface BackgroundImages {
  load(key: string): Promise<Blob | undefined>;
  save(key: string, image: Blob): Promise<SaveBackgroundResult>;
  remove(key: string): Promise<void>;
}

/** Pourquoi une image serait refusée, ou null si elle peut être gardée. */
export function backgroundRefusal(image: Blob): Exclude<SaveBackgroundResult, 'saved'> | null {
  if (!image.type.startsWith('image/')) return 'not-an-image';
  return image.size > MAX_BACKGROUND_BYTES ? 'too-big' : null;
}

export function createBackgroundImages(store: BackgroundImageStore): BackgroundImages {
  return {
    load: (key) => store.get(key),
    async save(key, image) {
      const refusal = backgroundRefusal(image);
      if (refusal) return refusal;
      await store.put(key, image);
      return 'saved';
    },
    remove: (key) => store.remove(key),
  };
}
