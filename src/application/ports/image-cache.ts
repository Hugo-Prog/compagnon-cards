/** Image gardée en local ; `bytes` vaut null quand le navigateur ne laisse pas mesurer sa taille. */
export interface StoredImage {
  bytes: number | null;
}

/** Port : cache des images hors ligne (Cache Storage dans le navigateur). */
export interface ImageCache {
  /** L'image si elle est déjà gardée, sinon null. Aucun appel réseau. */
  find(url: string): Promise<StoredImage | null>;
  /** Télécharge l'image (à un rythme mesuré) et la garde. */
  save(url: string): Promise<StoredImage>;
  remove(urls: readonly string[]): Promise<void>;
  /** Adresses de toutes les images gardées (cartes et icônes). Aucun appel réseau. */
  keys(): Promise<string[]>;
}
