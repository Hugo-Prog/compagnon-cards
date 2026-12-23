import { createStore } from 'zustand/vanilla';
import type { GetOfflineOverview } from '../../application/offline/get-offline-overview';
import {
  IncompleteDownloadError,
  type KeepSetOffline,
} from '../../application/offline/keep-set-offline';
import type { RemoveOfflineSet } from '../../application/offline/remove-offline-set';
import type { StorageEstimate } from '../../application/ports/device-storage';
import type { OfflineSet } from '../../domain/offline/offline-set';

/** Téléchargement en cours, annulé ou en échec ; absent une fois terminé. */
export interface SetDownload {
  status: 'downloading' | 'cancelled' | 'error';
  done: number;
  total: number;
  message: string | null;
}

export interface OfflineState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  sets: OfflineSet[];
  totalBytes: number;
  storage: StorageEstimate | null;
  persisted: boolean;
  downloads: Partial<Record<string, SetDownload>>;
  refresh: () => Promise<void>;
  keep: (setCode: string) => Promise<void>;
  cancel: (setCode: string) => void;
  remove: (setCode: string) => Promise<void>;
}

export const CANCELLED_MESSAGE =
  'Téléchargement annulé. Les images déjà gardées le restent : tu peux reprendre plus tard.';
export const DOWNLOAD_ERROR_MESSAGE =
  'Le téléchargement a échoué. Vérifie ta connexion, puis reprends : les images déjà gardées ne seront pas retéléchargées.';

function incompleteMessage(failed: number): string {
  const images = failed > 1 ? `${String(failed)} images n'ont` : "1 image n'a";
  return `${images} pas pu être téléchargée${failed > 1 ? 's' : ''}. Reprends le téléchargement pour réessayer.`;
}

/** L'extension gardée hors ligne, si elle l'est. */
export function offlineSetOf(state: OfflineState, setCode: string): OfflineSet | undefined {
  return state.sets.find((s) => s.set === setCode);
}

/** Store du hors ligne : téléchargements en cours et extensions gardées. */
export function createOfflineStore(deps: {
  keepSetOffline: KeepSetOffline;
  removeOfflineSet: RemoveOfflineSet;
  getOfflineOverview: GetOfflineOverview;
  /**
   * Appelé quand une extension vient d'être gardée en entier, avant de l'annoncer : ses
   * cartes ont pu être rechargées pendant le téléchargement, et les écrans qui les affichent
   * doivent les relire (sinon ils montreraient encore d'anciennes adresses d'images).
   */
  onKept?: (setCode: string) => Promise<void>;
}) {
  // Un contrôleur par téléchargement en cours, pour pouvoir l'annuler.
  const controllers = new Map<string, AbortController>();

  return createStore<OfflineState>()((set, get) => {
    const updateDownload = (setCode: string, download: SetDownload | undefined) => {
      set((s) => ({ downloads: { ...s.downloads, [setCode]: download } }));
    };

    return {
      status: 'idle',
      sets: [],
      totalBytes: 0,
      storage: null,
      persisted: false,
      downloads: {},

      async refresh() {
        set({ status: 'loading' });
        try {
          const overview = await deps.getOfflineOverview();
          set({ status: 'ready', ...overview });
        } catch {
          set({ status: 'error' });
        }
      },

      async keep(setCode) {
        if (controllers.has(setCode)) return;
        const controller = new AbortController();
        controllers.set(setCode, controller);
        updateDownload(setCode, { status: 'downloading', done: 0, total: 0, message: null });
        try {
          await deps.keepSetOffline(setCode, {
            signal: controller.signal,
            onProgress: ({ done, total }) => {
              updateDownload(setCode, { status: 'downloading', done, total, message: null });
            },
          });
          await deps.onKept?.(setCode).catch(() => undefined);
          updateDownload(setCode, undefined);
          await get().refresh();
        } catch (error) {
          const previous = get().downloads[setCode];
          const progress = { done: previous?.done ?? 0, total: previous?.total ?? 0 };
          if (controller.signal.aborted) {
            updateDownload(setCode, {
              status: 'cancelled',
              ...progress,
              message: CANCELLED_MESSAGE,
            });
          } else {
            const message =
              error instanceof IncompleteDownloadError
                ? incompleteMessage(error.failed)
                : DOWNLOAD_ERROR_MESSAGE;
            updateDownload(setCode, { status: 'error', ...progress, message });
          }
        } finally {
          controllers.delete(setCode);
        }
      },

      cancel(setCode) {
        controllers.get(setCode)?.abort();
      },

      async remove(setCode) {
        await deps.removeOfflineSet(setCode);
        updateDownload(setCode, undefined);
        await get().refresh();
      },
    };
  });
}

export type OfflineStore = ReturnType<typeof createOfflineStore>;
