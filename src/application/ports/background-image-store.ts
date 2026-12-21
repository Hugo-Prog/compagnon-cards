/**
 * Port : les images de fond que la personne choisit sur son appareil pour l'écran de partie.
 * Elles restent sur l'appareil : jamais envoyées, jamais dans le dépôt. La clé dit à quoi
 * l'image sert : le code de son extension (« spm »).
 */
export interface BackgroundImageStore {
  get(key: string): Promise<Blob | undefined>;
  put(key: string, image: Blob): Promise<void>;
  remove(key: string): Promise<void>;
}
