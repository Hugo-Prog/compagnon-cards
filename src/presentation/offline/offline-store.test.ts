import { describe, expect, it, vi } from 'vitest';
import type { OfflineOverview } from '../../application/offline/get-offline-overview';
import {
  IncompleteDownloadError,
  type KeepSetOffline,
} from '../../application/offline/keep-set-offline';
import { never } from '../../test/render-app';
import {
  CANCELLED_MESSAGE,
  createOfflineStore,
  DOWNLOAD_ERROR_MESSAGE,
  offlineSetOf,
} from './offline-store';

const kept = { set: 'tst', downloadedAt: new Date('2026-12-11'), imageCount: 4, bytes: 400 };
const overview = (sets = [kept]): OfflineOverview => ({
  sets,
  totalBytes: 400,
  storage: null,
  persisted: true,
});

function setup(
  keepSetOffline: KeepSetOffline,
  getOfflineOverview = () => Promise.resolve(overview()),
) {
  const removeOfflineSet = vi.fn(() => Promise.resolve());
  const store = createOfflineStore({ keepSetOffline, removeOfflineSet, getOfflineOverview });
  return { store, removeOfflineSet };
}

describe('offline-store', () => {
  it('suit la progression puis relit les extensions gardées', async () => {
    const { store } = setup((_code, { onProgress } = {}) => {
      onProgress?.({ done: 1, total: 4 });
      expect(store.getState().downloads.tst).toMatchObject({
        status: 'downloading',
        done: 1,
        total: 4,
      });
      return Promise.resolve(kept);
    });

    await store.getState().keep('tst');

    expect(store.getState().downloads.tst).toBeUndefined();
    expect(offlineSetOf(store.getState(), 'tst')).toEqual(kept);
    expect(store.getState().status).toBe('ready');
  });

  it('fait relire les cartes de l’extension avant de l’annoncer gardée', async () => {
    const journal: string[] = [];
    const store = createOfflineStore({
      keepSetOffline: () => {
        journal.push('téléchargement');
        return Promise.resolve(kept);
      },
      removeOfflineSet: () => Promise.resolve(),
      getOfflineOverview: () => {
        journal.push('extensions gardées relues');
        return Promise.resolve(overview());
      },
      onKept: (setCode) => {
        // Le téléchargement est encore affiché : pas de « ✓ Gardée » sur d'anciennes cartes.
        expect(store.getState().downloads[setCode]?.status).toBe('downloading');
        journal.push(`cartes relues : ${setCode}`);
        return Promise.resolve();
      },
    });

    await store.getState().keep('tst');

    expect(journal).toEqual(['téléchargement', 'cartes relues : tst', 'extensions gardées relues']);
    expect(store.getState().downloads.tst).toBeUndefined();
  });

  it('une relecture des cartes en échec ne fait pas échouer le téléchargement réussi', async () => {
    const store = createOfflineStore({
      keepSetOffline: () => Promise.resolve(kept),
      removeOfflineSet: () => Promise.resolve(),
      getOfflineOverview: () => Promise.resolve(overview()),
      onKept: () => Promise.reject(new Error('technique')),
    });

    await store.getState().keep('tst');

    expect(store.getState().downloads.tst).toBeUndefined();
    expect(offlineSetOf(store.getState(), 'tst')).toEqual(kept);
  });

  it('ne fait pas relire les cartes après un téléchargement en échec', async () => {
    const onKept = vi.fn(() => Promise.resolve());
    const store = createOfflineStore({
      keepSetOffline: () => Promise.reject(new Error('réseau')),
      removeOfflineSet: () => Promise.resolve(),
      getOfflineOverview: () => Promise.resolve(overview()),
      onKept,
    });

    await store.getState().keep('tst');

    expect(onKept).not.toHaveBeenCalled();
    expect(store.getState().downloads.tst?.status).toBe('error');
  });

  it('ne lance pas deux fois le même téléchargement', () => {
    const keepSetOffline = vi.fn<KeepSetOffline>(never);
    const { store } = setup(keepSetOffline);

    void store.getState().keep('tst');
    void store.getState().keep('tst');

    expect(keepSetOffline).toHaveBeenCalledTimes(1);
  });

  it('annule un téléchargement en cours', async () => {
    const { store } = setup(
      (_code, { signal, onProgress } = {}) =>
        new Promise((_resolve, reject) => {
          onProgress?.({ done: 3, total: 10 });
          signal?.addEventListener('abort', () => {
            reject(new DOMException('annulé', 'AbortError'));
          });
        }),
    );

    const running = store.getState().keep('tst');
    store.getState().cancel('tst');
    await running;

    expect(store.getState().downloads.tst).toEqual({
      status: 'cancelled',
      done: 3,
      total: 10,
      message: CANCELLED_MESSAGE,
    });
  });

  it('explique un échec, complet ou partiel', async () => {
    const { store } = setup(() => Promise.reject(new Error('réseau')));
    await store.getState().keep('tst');
    expect(store.getState().downloads.tst).toMatchObject({
      status: 'error',
      message: DOWNLOAD_ERROR_MESSAGE,
    });

    const partiel = setup(() => Promise.reject(new IncompleteDownloadError(3))).store;
    await partiel.getState().keep('tst');
    expect(partiel.getState().downloads.tst?.message).toContain(
      "3 images n'ont pas pu être téléchargées",
    );

    const une = setup(() => Promise.reject(new IncompleteDownloadError(1))).store;
    await une.getState().keep('tst');
    expect(une.getState().downloads.tst?.message).toContain("1 image n'a pas pu être téléchargée.");
  });

  it('supprime une extension puis relit la liste', async () => {
    const getOfflineOverview = vi.fn(() => Promise.resolve(overview([])));
    const { store, removeOfflineSet } = setup(never, getOfflineOverview);

    await store.getState().remove('tst');

    expect(removeOfflineSet).toHaveBeenCalledWith('tst');
    expect(getOfflineOverview).toHaveBeenCalled();
    expect(store.getState().sets).toEqual([]);
  });

  it('signale une lecture impossible', async () => {
    const { store } = setup(never, () => Promise.reject(new Error('IndexedDB')));

    await store.getState().refresh();

    expect(store.getState().status).toBe('error');
  });
});
