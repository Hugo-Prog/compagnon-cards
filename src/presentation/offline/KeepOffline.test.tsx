import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { KeepSetOffline } from '../../application/offline/keep-set-offline';
import type { OfflineSet } from '../../domain/offline/offline-set';
import { makeCard } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCardsStore } from '../cards/cards-store';
import { createOfflineStore } from './offline-store';

const carte = (n: string) =>
  makeCard({
    id: `c${n}`,
    collectorNumber: n,
    images: {
      small: `https://images.test/small/${n}.jpg`,
      normal: `https://images.test/normal/${n}.jpg`,
      artCrop: `https://images.test/art/${n}.jpg`,
    },
  });
const cartes = [carte('1'), carte('2')];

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

/** Ouvre la fenêtre « Garder hors ligne » depuis le bouton de téléchargement du bandeau. */
async function ouvrir(user: ReturnType<typeof userEvent.setup>) {
  const bouton = await screen.findByRole('button', { name: /^Hors ligne/ });
  await vi.waitFor(() => {
    expect(bouton).toBeEnabled();
  });
  await user.click(bouton);
  return screen.getByRole('dialog', { name: /^Garder .+ hors ligne$/ });
}

describe('Garder hors ligne (galerie)', () => {
  it('annonce la place estimée avant de télécharger', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.reject(new Error('inutile')));

    const fenetre = await ouvrir(user);
    expect(within(fenetre).getByRole('button', { name: 'Garder hors ligne' })).toBeInTheDocument();
    expect(screen.getByText(/Environ 200 Ko : les images des 2 cartes/)).toBeInTheDocument();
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

    const fenetre = await ouvrir(user);
    await user.click(within(fenetre).getByRole('button', { name: 'Garder hors ligne' }));
    expect(within(fenetre).getByText('Téléchargement : 1 sur 4 images')).toBeInTheDocument();
    expect(within(fenetre).getByRole('progressbar')).toHaveAttribute('value', '1');

    // Fermée, la fenêtre laisse le bouton suivre la progression ; il la rouvre.
    await user.click(within(fenetre).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const bouton = screen.getByRole('button', { name: 'Hors ligne : 1 / 4 images' });
    expect(bouton).toHaveStyle({ '--progression': '25%' });
    await user.click(bouton);
    const rouverte = screen.getByRole('dialog');
    await user.click(within(rouverte).getByRole('button', { name: 'Annuler' }));

    expect(await within(rouverte).findByText(/Téléchargement annulé/)).toBeInTheDocument();
    expect(
      within(rouverte).getByRole('button', { name: 'Reprendre le téléchargement' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hors ligne' })).toBeInTheDocument();
  });

  it('indique quand l’extension est gardée, avec un lien vers les réglages', async () => {
    const user = userEvent.setup();
    renderGallery(() =>
      Promise.resolve({
        set: 'tst',
        downloadedAt: new Date(2026, 11, 11),
        imageCount: 4,
        bytes: 28_400_000,
      }),
    );

    await user.click(within(await ouvrir(user)).getByRole('button', { name: 'Garder hors ligne' }));

    expect(
      await screen.findByText(/Gardée hors ligne le 11\/12\/2026 \(28,4 Mo\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Hors ligne : extension gardée' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gérer dans les réglages' })).toHaveAttribute(
      'href',
      '/reglages?onglet=hors-ligne',
    );
  });

  it('affiche l’erreur et propose de reprendre', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.reject(new Error('réseau')));

    await user.click(within(await ouvrir(user)).getByRole('button', { name: 'Garder hors ligne' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Le téléchargement a échoué');
    expect(screen.getByRole('button', { name: 'Reprendre le téléchargement' })).toBeInTheDocument();
  });

  it('prépare le téléchargement avant de connaître le nombre d’images', async () => {
    const user = userEvent.setup();
    renderGallery(() => new Promise(() => undefined));

    const fenetre = await ouvrir(user);
    await user.click(within(fenetre).getByRole('button', { name: 'Garder hors ligne' }));

    expect(within(fenetre).getByText('Préparation du téléchargement…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hors ligne : préparation…' })).toBeInTheDocument();
  });
});
