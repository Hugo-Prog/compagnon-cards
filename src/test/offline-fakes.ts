import type { DeviceStorage } from '../application/ports/device-storage';
import type { ImageCache, StoredImage } from '../application/ports/image-cache';
import type { OfflineSetStore } from '../application/ports/offline-set-store';
import type { OfflineSet } from '../domain/offline/offline-set';

/** Cache d'images en mémoire ; `failing` liste les adresses dont le téléchargement échoue. */
export class MemoryImageCache implements ImageCache {
  readonly stored = new Map<string, StoredImage>();
  readonly saved: string[] = [];
  failing = new Set<string>();
  bytesPerImage: number | null = 1000;

  find(url: string): Promise<StoredImage | null> {
    return Promise.resolve(this.stored.get(url) ?? null);
  }

  save(url: string): Promise<StoredImage> {
    if (this.failing.has(url)) {
      return Promise.reject(new Error(`échec : ${url}`));
    }
    const image = { bytes: this.bytesPerImage };
    this.stored.set(url, image);
    this.saved.push(url);
    return Promise.resolve(image);
  }

  remove(urls: readonly string[]): Promise<void> {
    for (const url of urls) this.stored.delete(url);
    return Promise.resolve();
  }

  keys(): Promise<string[]> {
    return Promise.resolve([...this.stored.keys()]);
  }
}

export class MemoryOfflineSetStore implements OfflineSetStore {
  readonly entries = new Map<string, OfflineSet>();

  list(): Promise<OfflineSet[]> {
    return Promise.resolve([...this.entries.values()]);
  }

  save(entry: OfflineSet): Promise<void> {
    this.entries.set(entry.set, entry);
    return Promise.resolve();
  }

  remove(setCode: string): Promise<void> {
    this.entries.delete(setCode);
    return Promise.resolve();
  }
}

export function fakeDeviceStorage(overrides: Partial<DeviceStorage> = {}): DeviceStorage {
  return {
    persist: () => Promise.resolve(true),
    isPersisted: () => Promise.resolve(true),
    estimate: () => Promise.resolve({ usage: 5_000_000, quota: 1_000_000_000 }),
    ...overrides,
  };
}
