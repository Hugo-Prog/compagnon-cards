import { describe, expect, it, vi } from 'vitest';
import { OFFLINE_IMAGE_FORMAT } from '../../domain/offline/offline-set';
import { makeCard } from '../../test/fixtures';
import { fakeProgress, fakeStage } from '../../test/manual-catalog';
import { MemoryOfflineSetStore } from '../../test/offline-fakes';
import type { LoadSetCardsResult } from '../cards/load-set-cards';
import { createRenewOfflineSet, withOfflineRenewal } from './renew-offline-set';

const GARDEE_LE = new Date('2026-12-11T10:00:00Z');
const charge = (source: LoadSetCardsResult['source']): LoadSetCardsResult => ({
  cards: [makeCard()],
  fetchedAt: new Date('2026-12-28T09:00:00Z'),
  source,
});

/** Extension « tst » gardée hors ligne avec la 0.4.0-beta.1 : images JPEG, entrée sans version. */
async function setup({ enLigne = true } = {}) {
  const offlineSets = new MemoryOfflineSetStore();
  await offlineSets.save({ set: 'tst', downloadedAt: GARDEE_LE, imageCount: 4, bytes: 400_000 });
  const startDownload = vi.fn<(setCode: string) => void>();
  let connecte = enLigne;
  const renew = createRenewOfflineSet({
    offlineSets,
    canDownload: () => connecte,
    startDownload,
  });
  return {
    offlineSets,
    renew,
    startDownload,
    connecter: (valeur: boolean) => {
      connecte = valeur;
    },
  };
}

describe('renewOfflineSet', () => {
  it('relance le téléchargement d’une extension gardée avec d’anciennes images, dès que ses cartes sont rechargées', async () => {
    const { renew, startDownload } = await setup();

    await expect(renew('tst', charge('network'))).resolves.toBe(true);

    expect(startDownload).toHaveBeenCalledExactlyOnceWith('tst');
  });

  it('le relance aussi quand les cartes à jour viennent du cache (téléchargement interrompu la fois d’avant)', async () => {
    const { renew, startDownload } = await setup();

    await expect(renew('tst', charge('cache'))).resolves.toBe(true);

    expect(startDownload).toHaveBeenCalledOnce();
  });

  it('ne tente qu’une fois par extension : après une annulation ou un échec, c’est au joueur de reprendre', async () => {
    const { renew, startDownload } = await setup();

    await renew('tst', charge('network'));
    await expect(renew('tst', charge('cache'))).resolves.toBe(false);
    await expect(renew('TST', charge('cache'))).resolves.toBe(false);

    expect(startDownload).toHaveBeenCalledOnce();
  });

  it('deux chargements simultanés de la même extension ne lancent qu’un téléchargement', async () => {
    const { renew, startDownload } = await setup();

    const lances = await Promise.all([
      renew('tst', charge('network')),
      renew('tst', charge('network')),
    ]);

    expect(lances.filter(Boolean)).toHaveLength(1);
    expect(startDownload).toHaveBeenCalledOnce();
  });

  it('reconnaît l’extension quelle que soit la casse de son code', async () => {
    const { renew, startDownload } = await setup();

    await expect(renew('TST', charge('network'))).resolves.toBe(true);

    // Le téléchargement est lancé sous le code donné par l'écran, qui le suit sous ce nom.
    expect(startDownload).toHaveBeenCalledExactlyOnceWith('TST');
  });

  it('ne fait rien pour une extension qui n’est pas gardée hors ligne', async () => {
    const { renew, startDownload } = await setup();

    await expect(renew('aaa', charge('network'))).resolves.toBe(false);

    expect(startDownload).not.toHaveBeenCalled();
  });

  it('ne fait rien pour une extension déjà gardée avec les images WebP', async () => {
    const { renew, startDownload, offlineSets } = await setup();
    await offlineSets.save({
      set: 'tst',
      downloadedAt: GARDEE_LE,
      imageCount: 4,
      bytes: 240_000,
      imageFormat: OFFLINE_IMAGE_FORMAT,
    });

    await expect(renew('tst', charge('network'))).resolves.toBe(false);

    expect(startDownload).not.toHaveBeenCalled();
  });

  it('ne fait rien tant que les cartes sont d’anciennes cartes servies faute de réseau', async () => {
    const { renew, startDownload } = await setup();

    await expect(renew('tst', charge('stale-cache'))).resolves.toBe(false);
    expect(startDownload).not.toHaveBeenCalled();

    // Les cartes sont enfin rechargées : la tentative n'a pas été consommée.
    await expect(renew('tst', charge('network'))).resolves.toBe(true);
  });

  it('ne lance rien hors ligne ou en mode économie de données, et réessaie au chargement suivant', async () => {
    const { renew, startDownload, connecter } = await setup({ enLigne: false });

    await expect(renew('tst', charge('cache'))).resolves.toBe(false);
    expect(startDownload).not.toHaveBeenCalled();

    connecter(true);
    await expect(renew('tst', charge('cache'))).resolves.toBe(true);
    expect(startDownload).toHaveBeenCalledOnce();
  });
});

describe('withOfflineRenewal', () => {
  it('rend les cartes chargées, puis prévient la remise à jour avec leur origine', async () => {
    const resultat = charge('network');
    const renew = vi.fn(() => Promise.resolve(true));
    const load = withOfflineRenewal(() => Promise.resolve(resultat), renew);

    await expect(load('tst')).resolves.toBe(resultat);

    expect(renew).toHaveBeenCalledExactlyOnceWith('tst', resultat);
  });

  it('n’attend pas la remise à jour pour rendre les cartes', async () => {
    const jamais = new Promise<boolean>(() => undefined);
    const load = withOfflineRenewal(
      () => Promise.resolve(charge('cache')),
      () => jamais,
    );

    await expect(load('tst')).resolves.toMatchObject({ source: 'cache' });
  });

  it('une remise à jour en échec ne casse pas le chargement', async () => {
    const load = withOfflineRenewal(
      () => Promise.resolve(charge('network')),
      () => Promise.reject(new Error('IndexedDB indisponible')),
    );

    await expect(load('tst')).resolves.toMatchObject({ source: 'network' });
  });

  it('ne prévient pas la remise à jour quand le chargement échoue', async () => {
    const renew = vi.fn(() => Promise.resolve(false));
    const load = withOfflineRenewal(() => Promise.reject(new Error('hors ligne')), renew);

    await expect(load('tst')).rejects.toThrow('hors ligne');

    expect(renew).not.toHaveBeenCalled();
  });

  it('laisse passer `onDeviceCards` : les cartes de l’appareil arrivent avant le résultat, et la remise à jour ne suit que lui', async () => {
    const appareil = { cards: [makeCard({ id: 'vieille' })], fetchedAt: GARDEE_LE };
    const resultat = charge('network');
    let finir: (result: LoadSetCardsResult) => void = () => undefined;
    const renew = vi.fn(() => Promise.resolve(true));
    const load = withOfflineRenewal((_code, options) => {
      options?.onDeviceCards?.(appareil);
      return new Promise<LoadSetCardsResult>((resolve) => {
        finir = resolve;
      });
    }, renew);
    const onDeviceCards = vi.fn();

    const chargement = load('tst', { onDeviceCards });

    // Montrées tout de suite ; des cartes pas encore confirmées ne relancent aucun téléchargement.
    expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith(appareil);
    expect(renew).not.toHaveBeenCalled();

    finir(resultat);
    await expect(chargement).resolves.toBe(resultat);
    expect(renew).toHaveBeenCalledExactlyOnceWith('tst', resultat);
  });

  it('laisse passer `onProgress` : le téléchargement se suit au fil des pages, et une liste partielle ne relance rien', async () => {
    const page = {
      progress: { ...fakeProgress(fakeStage(1, 2, 1, 2)), state: 'running' as const },
      cards: [makeCard({ id: 'page-1' })],
    };
    const renew = vi.fn(() => Promise.resolve(true));
    const load = withOfflineRenewal((_code, options) => {
      options?.onProgress?.(page);
      return Promise.reject(new Error('arrêt en route'));
    }, renew);
    const onProgress = vi.fn();

    await expect(load('tst', { onProgress })).rejects.toThrow('arrêt en route');

    expect(onProgress).toHaveBeenCalledExactlyOnceWith(page);
    expect(renew).not.toHaveBeenCalled();
  });
});
