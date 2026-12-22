import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { KeepSetOffline } from '../../application/offline/keep-set-offline';
import { OFFLINE_IMAGE_FORMAT, type OfflineSet } from '../../domain/offline/offline-set';
import { makeCard } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCardsStore } from '../cards/cards-store';
import { REDOWNLOAD_MESSAGE } from './KeepOffline';
import { createOfflineStore } from './offline-store';

const carte = (n: string) =>
  makeCard({
    id: `c${n}`,
    collectorNumber: n,
    images: {
      small: `https://images.test/thumb/${n}.webp`,
      normal: `https://images.test/grid/${n}.webp`,
      artCrop: `https://images.test/art/${n}.webp`,
    },
  });
const cartes = [carte('1'), carte('2')];

/** Extension gardée avec la version courante : images WebP. */
const gardee: OfflineSet = {
  set: 'tst',
  downloadedAt: new Date(2026, 11, 22),
  imageCount: 4,
  bytes: 236_000,
  imageFormat: OFFLINE_IMAGE_FORMAT,
};
/** Extension gardée par la 0.4.0-beta.1 : images JPEG, pas de version. */
const gardeeEnJpeg: OfflineSet = {
  set: 'tst',
  downloadedAt: new Date(2026, 11, 11),
  imageCount: 4,
  bytes: 400_000,
};

function renderGallery(keepSetOffline: KeepSetOffline, sets: OfflineSet[] = []) {
  let gardees = sets;
  const offlineStore = createOfflineStore({
    keepSetOffline: async (code, options) => {
      const entry = await keepSetOffline(code, options);
      gardees = [entry];
      return entry;
    },
    removeOfflineSet: () => Promise.resolve(),
    getOfflineOverview: () =>
      Promise.resolve({ sets: gardees, totalBytes: 0, storage: null, persisted: false }),
  });
  const cardsStore = createCardsStore(() =>
    Promise.resolve({ cards: cartes, fetchedAt: new Date(), source: 'network' }),
  );
  return renderRoute('/extensions/tst', makeServices({ cardsStore, offlineStore }));
}

describe('Garder hors ligne (galerie)', () => {
  it('annonce la place estimée avant de télécharger', async () => {
    renderGallery(() => Promise.reject(new Error('inutile')));

    expect(await screen.findByRole('button', { name: 'Garder hors ligne' })).toBeInTheDocument();
    expect(screen.getByText(/Environ 118 Ko : les images des 2 cartes/)).toBeInTheDocument();
  });

  it('montre la progression, permet d’annuler puis de reprendre', async () => {
    const user = userEvent.setup();
    renderGallery(
      (_code, { signal, onProgress } = {}) =>
        new Promise((_resolve, reject) => {
          onProgress?.({ done: 1, total: 4 });
          signal?.addEventListener('abort', () => {
            reject(new DOMException('annulé', 'AbortError'));
          });
        }),
    );

    await user.click(await screen.findByRole('button', { name: 'Garder hors ligne' }));
    expect(screen.getByText('Téléchargement : 1 sur 4 images')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '1');

    await user.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(await screen.findByText(/Téléchargement annulé/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reprendre le téléchargement' })).toBeInTheDocument();
  });

  it('indique quand l’extension est gardée, avec un lien vers les réglages', async () => {
    const user = userEvent.setup();
    renderGallery(() =>
      Promise.resolve({
        set: 'tst',
        downloadedAt: new Date(2026, 11, 11),
        imageCount: 4,
        bytes: 28_400_000,
        imageFormat: OFFLINE_IMAGE_FORMAT,
      }),
    );

    await user.click(await screen.findByRole('button', { name: 'Garder hors ligne' }));

    expect(
      await screen.findByText(/Gardée hors ligne le 11\/12\/2026 \(28,4 Mo\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gérer dans les réglages' })).toHaveAttribute(
      'href',
      '/reglages',
    );
  });

  it('n’annonce pas complète une extension gardée avant les images WebP', async () => {
    renderGallery(() => Promise.reject(new Error('inutile')), [gardeeEnJpeg]);

    expect(
      await screen.findByRole('button', { name: 'Retélécharger les images' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(REDOWNLOAD_MESSAGE);
    expect(screen.queryByText(/Gardée hors ligne le/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Garder hors ligne' })).not.toBeInTheDocument();
  });

  it('retélécharge ses images, puis l’annonce de nouveau gardée', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(gardee), [gardeeEnJpeg]);

    await user.click(await screen.findByRole('button', { name: 'Retélécharger les images' }));

    expect(
      await screen.findByText(/Gardée hors ligne le 22\/12\/2026 \(236 Ko\)/),
    ).toBeInTheDocument();
    expect(screen.queryByText(REDOWNLOAD_MESSAGE)).not.toBeInTheDocument();
  });

  it('si le retéléchargement échoue, garde l’erreur et propose de reprendre', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.reject(new Error('réseau')), [gardeeEnJpeg]);

    await user.click(await screen.findByRole('button', { name: 'Retélécharger les images' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Le téléchargement a échoué');
    expect(screen.getByRole('button', { name: 'Reprendre le téléchargement' })).toBeInTheDocument();
    expect(screen.queryByText(/Gardée hors ligne le/)).not.toBeInTheDocument();
  });

  it('annonce gardée une extension téléchargée avec la version courante', async () => {
    renderGallery(() => Promise.reject(new Error('inutile')), [gardee]);

    expect(await screen.findByText(/Gardée hors ligne le 22\/12\/2026/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hors ligne|Retélécharger/ })).toBeNull();
  });

  it('affiche l’erreur et propose de reprendre', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.reject(new Error('réseau')));

    await user.click(await screen.findByRole('button', { name: 'Garder hors ligne' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Le téléchargement a échoué');
    expect(screen.getByRole('button', { name: 'Reprendre le téléchargement' })).toBeInTheDocument();
  });

  it('prépare le téléchargement avant de connaître le nombre d’images', async () => {
    const user = userEvent.setup();
    renderGallery(() => new Promise(() => undefined));

    await user.click(await screen.findByRole('button', { name: 'Garder hors ligne' }));

    expect(screen.getByText('Préparation du téléchargement…')).toBeInTheDocument();
  });
});
