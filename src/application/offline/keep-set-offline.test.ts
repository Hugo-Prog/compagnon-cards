import { describe, expect, it, vi } from 'vitest';
import { ESTIMATED_IMAGE_BYTES, type OfflineProgress } from '../../domain/offline/offline-set';
import { makeCard } from '../../test/fixtures';
import {
  fakeDeviceStorage,
  MemoryImageCache,
  MemoryOfflineSetStore,
} from '../../test/offline-fakes';
import { createKeepSetOffline, IncompleteDownloadError } from './keep-set-offline';

const NOW = new Date('2026-12-11T10:00:00Z');

const card = (n: number) =>
  makeCard({
    id: `c${String(n)}`,
    collectorNumber: String(n),
    images: {
      small: `https://images.test/small/${String(n)}.jpg`,
      normal: `https://images.test/normal/${String(n)}.jpg`,
      artCrop: `https://images.test/art/${String(n)}.jpg`,
    },
  });

function setup(cards = [card(1), card(2)]) {
  const images = new MemoryImageCache();
  const offlineSets = new MemoryOfflineSetStore();
  const persist = vi.fn(() => Promise.resolve(true));
  const loadSetCards = vi.fn(() =>
    Promise.resolve({ cards, fetchedAt: NOW, source: 'cache' as const }),
  );
  const keep = createKeepSetOffline({
    loadSetCards,
    loadSymbols: () => Promise.resolve([{ code: 'R', svgUri: 'https://icons.test/R.svg' }]),
    images,
    offlineSets,
    storage: fakeDeviceStorage({ persist }),
    clock: { now: () => NOW },
  });
  return { keep, images, offlineSets, persist, loadSetCards };
}

describe('keepSetOffline', () => {
  it('garde les images et les icônes, puis enregistre l’extension', async () => {
    const { keep, images, offlineSets, persist, loadSetCards } = setup();
    const progress: OfflineProgress[] = [];

    const entry = await keep('TST', { onProgress: (p) => progress.push(p) });

    expect(loadSetCards).toHaveBeenCalledWith('tst');
    expect(persist).toHaveBeenCalled();
    expect(images.saved).toHaveLength(5);
    expect(images.saved).toContain('https://icons.test/R.svg');
    expect(entry).toEqual({ set: 'tst', downloadedAt: NOW, imageCount: 4, bytes: 4000 });
    expect(await offlineSets.list()).toEqual([entry]);
    expect(progress[0]).toEqual({ done: 0, total: 5 });
    expect(progress.at(-1)).toEqual({ done: 5, total: 5 });
  });

  it('saute les images déjà gardées : relancer reprend le téléchargement', async () => {
    const { keep, images } = setup();
    images.stored.set('https://images.test/small/1.jpg', { bytes: 700 });

    const entry = await keep('tst');

    expect(images.saved).not.toContain('https://images.test/small/1.jpg');
    expect(entry.bytes).toBe(700 + 3 * 1000);
  });

  it('estime la taille quand le navigateur ne la donne pas', async () => {
    const { keep, images } = setup([card(1)]);
    images.bytesPerImage = null;

    const entry = await keep('tst');

    expect(entry.bytes).toBe(ESTIMATED_IMAGE_BYTES.small + ESTIMATED_IMAGE_BYTES.normal);
  });

  it('continue malgré une persistance refusée ou des icônes indisponibles', async () => {
    const images = new MemoryImageCache();
    const keep = createKeepSetOffline({
      loadSetCards: () => Promise.resolve({ cards: [card(1)], fetchedAt: NOW, source: 'network' }),
      loadSymbols: () => Promise.reject(new Error('hors ligne')),
      images,
      offlineSets: new MemoryOfflineSetStore(),
      storage: fakeDeviceStorage({ persist: () => Promise.reject(new Error('refus')) }),
      clock: { now: () => NOW },
    });

    await expect(keep('tst')).resolves.toMatchObject({ imageCount: 2 });
  });

  it('signale les images manquantes sans enregistrer l’extension', async () => {
    const { keep, images, offlineSets } = setup();
    images.failing.add('https://images.test/normal/2.jpg');

    const error = await keep('tst').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(IncompleteDownloadError);
    expect((error as IncompleteDownloadError).failed).toBe(1);
    expect(images.saved).toHaveLength(4);
    expect(offlineSets.entries.size).toBe(0);
  });

  it('une icône manquante n’empêche pas de garder l’extension', async () => {
    const { keep, images } = setup();
    images.failing.add('https://icons.test/R.svg');

    await expect(keep('tst')).resolves.toMatchObject({ imageCount: 4 });
  });

  it('s’arrête dès l’annulation, en gardant les images déjà téléchargées', async () => {
    const { keep, images, offlineSets } = setup();
    const controller = new AbortController();

    const result = keep('tst', {
      signal: controller.signal,
      onProgress: ({ done }) => {
        if (done === 2) controller.abort();
      },
    });

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(images.saved).toHaveLength(2);
    expect(offlineSets.entries.size).toBe(0);
  });

  it('signale l’annulation même si elle interrompt un téléchargement', async () => {
    const { keep, images } = setup();
    const controller = new AbortController();
    images.save = () => {
      controller.abort();
      return Promise.reject(new Error('interrompu'));
    };

    await expect(keep('tst', { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
