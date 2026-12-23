import type { ImageCache, StoredImage } from '../../application/ports/image-cache';
import { RequestQueue } from '../scryfall/request-queue';

/**
 * Nom du cache des images gardées hors ligne. Le service worker cherche dans tous les
 * caches de l'appli (`caches.match`) : il trouve donc ces images sans connaître ce nom.
 */
export const OFFLINE_IMAGE_CACHE = 'compagnon-images-hors-ligne';

/** Seules les images de Scryfall (cartes, dos des cartes et icônes) sont gardées. */
const ALLOWED_ORIGINS = new Set([
  'https://cards.scryfall.io',
  'https://backs.scryfall.io',
  'https://svgs.scryfall.io',
]);

export interface CacheStorageImageCacheOptions {
  caches?: CacheStorage;
  fetch?: typeof fetch;
  /** Par défaut, 10 images par seconde au plus, comme pour l'API. */
  queue?: RequestQueue;
  cacheName?: string;
}

/** Taille d'une réponse ; null si elle est « opaque » (le navigateur la cache). */
async function sizeOf(response: Response): Promise<number | null> {
  if (response.type === 'opaque') return null;
  return (await response.clone().blob()).size;
}

/** Adaptateur : réalise le port ImageCache avec le Cache Storage du navigateur. */
export class CacheStorageImageCache implements ImageCache {
  private readonly caches: CacheStorage;
  private readonly fetch: typeof fetch;
  private readonly queue: RequestQueue;
  private readonly cacheName: string;

  constructor(options: CacheStorageImageCacheOptions = {}) {
    this.caches = options.caches ?? globalThis.caches;
    this.fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.queue = options.queue ?? new RequestQueue();
    this.cacheName = options.cacheName ?? OFFLINE_IMAGE_CACHE;
  }

  async find(url: string): Promise<StoredImage | null> {
    const cache = await this.caches.open(this.cacheName);
    const response = await cache.match(url);
    return response ? { bytes: await sizeOf(response) } : null;
  }

  async save(url: string): Promise<StoredImage> {
    if (!ALLOWED_ORIGINS.has(new URL(url).origin)) {
      throw new Error(`Adresse d'image refusée : ${url}`);
    }
    const response = await this.queue.enqueue(() => this.download(url));
    const bytes = await sizeOf(response);
    const cache = await this.caches.open(this.cacheName);
    await cache.put(url, response);
    return { bytes };
  }

  async remove(urls: readonly string[]): Promise<void> {
    const cache = await this.caches.open(this.cacheName);
    await Promise.all(urls.map((url) => cache.delete(url)));
  }

  async keys(): Promise<string[]> {
    const cache = await this.caches.open(this.cacheName);
    return (await cache.keys()).map((request) => request.url);
  }

  /**
   * Téléchargement en CORS (taille mesurable) ; si le serveur ne l'autorise pas,
   * repli en « no-cors » : l'image reste affichable, mais sa taille est inconnue.
   */
  private async download(url: string): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetch(url, { mode: 'cors', credentials: 'omit' });
    } catch {
      response = await this.fetch(url, { mode: 'no-cors', credentials: 'omit' });
    }
    if (response.type !== 'opaque' && !response.ok) {
      throw new Error(`Image indisponible (HTTP ${String(response.status)}) : ${url}`);
    }
    return response;
  }
}
