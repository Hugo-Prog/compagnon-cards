import type { OfflineSet } from '../../domain/offline/offline-set';

/** Port : liste des extensions gardées hors ligne. */
export interface OfflineSetStore {
  list(): Promise<OfflineSet[]>;
  save(entry: OfflineSet): Promise<void>;
  remove(setCode: string): Promise<void>;
}
