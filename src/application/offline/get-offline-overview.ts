import { totalOfflineBytes, type OfflineSet } from '../../domain/offline/offline-set';
import type { DeviceStorage, StorageEstimate } from '../ports/device-storage';
import type { OfflineSetStore } from '../ports/offline-set-store';

export interface OfflineOverview {
  /** Extensions gardées hors ligne, la plus récente d'abord. */
  sets: OfflineSet[];
  totalBytes: number;
  storage: StorageEstimate | null;
  /** Vrai si le navigateur s'est engagé à ne pas effacer les données. */
  persisted: boolean;
}

export type GetOfflineOverview = () => Promise<OfflineOverview>;

/** Cas d'usage « état du hors ligne », pour l'écran Réglages. */
export function createGetOfflineOverview(deps: {
  offlineSets: OfflineSetStore;
  storage: DeviceStorage;
}): GetOfflineOverview {
  return async () => {
    const sets = (await deps.offlineSets.list()).sort(
      (a, b) => b.downloadedAt.getTime() - a.downloadedAt.getTime(),
    );
    const [storage, persisted] = await Promise.all([
      deps.storage.estimate().catch(() => null),
      deps.storage.isPersisted().catch(() => false),
    ]);
    return { sets, totalBytes: totalOfflineBytes(sets), storage, persisted };
  };
}
