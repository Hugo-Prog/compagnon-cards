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
