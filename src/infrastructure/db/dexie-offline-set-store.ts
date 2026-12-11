import type { OfflineSetStore } from '../../application/ports/offline-set-store';
import type { OfflineSet } from '../../domain/offline/offline-set';
import type { CompagnonDatabase, DownloadRecord } from './database';

const toOfflineSet = (record: DownloadRecord): OfflineSet => ({
  set: record.set,
  downloadedAt: new Date(record.downloadedAt),
  imageCount: record.imageCount,
  bytes: record.bytes,
});

/** Adaptateur : réalise le port OfflineSetStore avec la table `downloads`. */
export class DexieOfflineSetStore implements OfflineSetStore {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async list(): Promise<OfflineSet[]> {
    return (await this.db.downloads.toArray()).map(toOfflineSet);
  }

  async save(entry: OfflineSet): Promise<void> {
    await this.db.downloads.put({ ...entry, downloadedAt: entry.downloadedAt.toISOString() });
  }

  async remove(setCode: string): Promise<void> {
    await this.db.downloads.delete(setCode);
  }
}
