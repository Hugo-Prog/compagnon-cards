import type { DeviceStorage, StorageEstimate } from '../../application/ports/device-storage';

/**
 * Adaptateur : réalise le port DeviceStorage avec `navigator.storage`.
 * Chaque fonction se contente d'une réponse prudente si le navigateur ne la propose pas.
 */
export function createBrowserDeviceStorage(
  // `navigator.storage`, absent des très vieux navigateurs, d'où `undefined` dans le type.
  storage: Partial<StorageManager> | undefined,
): DeviceStorage {
  return {
    async persist() {
      return storage?.persist ? storage.persist() : false;
    },
    async isPersisted() {
      return storage?.persisted ? storage.persisted() : false;
    },
    async estimate(): Promise<StorageEstimate | null> {
      if (!storage?.estimate) return null;
      const { usage, quota } = await storage.estimate();
      return usage === undefined || quota === undefined ? null : { usage, quota };
    },
  };
}
