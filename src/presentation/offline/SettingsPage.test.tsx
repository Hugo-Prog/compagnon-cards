import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { OfflineOverview } from '../../application/offline/get-offline-overview';
import { OFFLINE_IMAGE_FORMAT, type OfflineSet } from '../../domain/offline/offline-set';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { DEFAULT_APPEARANCE, setAppearance } from '../app/appearance';
import { createSetsStore } from '../sets/sets-store';
import { createOfflineStore } from './offline-store';

const gardee = (set: string, bytes: number): OfflineSet => ({
  set,
  downloadedAt: new Date(2026, 11, 11),
  imageCount: 600,
  bytes,
  imageFormat: OFFLINE_IMAGE_FORMAT,
});

function renderSettings(initial: OfflineSet[], extra: Partial<OfflineOverview> = {}) {
  let sets = initial;
  const offlineStore = createOfflineStore({
    keepSetOffline: () => Promise.reject(new Error('inutile')),
    removeOfflineSet: (code) => {
      sets = sets.filter((s) => s.set !== code);
      return Promise.resolve();
    },
    getOfflineOverview: () =>
      Promise.resolve({
        sets,
        totalBytes: sets.reduce((n, s) => n + s.bytes, 0),
        storage: null,
        persisted: false,
        ...extra,
      }),
  });
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  return renderRoute('/reglages', makeServices({ offlineStore, setsStore }));
}

afterEach(() => {
  setAppearance(DEFAULT_APPEARANCE);
});

describe('SettingsPage', () => {
  it("change le mode, l'ambiance et les animations de l'appli", async () => {
    const user = userEvent.setup();
    renderSettings([]);

    expect(await screen.findByRole('radio', { name: /^Sombre/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Celle de l’extension ouverte/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Clair/ }));
    await user.click(screen.getByRole('radio', { name: /Toile et bande dessinée, partout/ }));
    await user.click(screen.getByRole('radio', { name: /Réduites/ }));

    const root = document.documentElement;
    expect(screen.getByRole('radio', { name: /^Clair/ })).toBeChecked();
    expect(root.dataset.mode).toBe('clair');
    expect(root.dataset.ambiance).toBe('toile');
    expect(root.dataset.motion).toBe('reduites');

    await user.click(screen.getByRole('radio', { name: /Classique partout/ }));
    expect(root.dataset.ambiance).toBe('classique');
    expect(screen.getByRole('radio', { name: /Espace et passerelle, partout/ })).not.toBeChecked();
  });

  it('liste les extensions gardées, leur place et le total', async () => {
    renderSettings([gardee('tst', 30_000_000), gardee('abc', 12_500_000)]);

    const liste = await screen.findByRole('list');
    expect(within(liste).getByRole('link', { name: 'Terres de Test' })).toHaveAttribute(
      'href',
      '/extensions/tst',
    );
    expect(within(liste).getByText('ABC')).toBeInTheDocument();
    expect(within(liste).getByText(/30 Mo · 600 images · le 11\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText('Place occupée : 42,5 Mo')).toBeInTheDocument();
  });

  it('signale une extension gardée avant les images WebP, qui reste supprimable', async () => {
    const user = userEvent.setup();
    renderSettings([{ ...gardee('tst', 30_000_000), imageFormat: undefined }]);

    const liste = await screen.findByRole('list');
    expect(
      within(liste).getByText('Images à retélécharger (ouvre l’extension) · gardée le 11/12/2026'),
    ).toBeInTheDocument();
    expect(within(liste).queryByText(/600 images/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Supprimer Terres de Test' }));
    expect(await screen.findByText(/Aucune extension gardée hors ligne/)).toBeInTheDocument();
  });

  it('supprime une extension', async () => {
    const user = userEvent.setup();
    renderSettings([gardee('tst', 30_000_000)]);

    await user.click(await screen.findByRole('button', { name: 'Supprimer Terres de Test' }));

    expect(await screen.findByText(/Aucune extension gardée hors ligne/)).toBeInTheDocument();
  });

  it('montre le plafond du navigateur et la note pour iPhone', async () => {
    renderSettings([], { storage: { usage: 45_000_000, quota: 2_000_000_000 }, persisted: true });

    expect(
      await screen.findByText(
        /Plafond accordé à l'appli par le navigateur : 2 Go, dont 45 Mo utilisés/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/s'est engagé à ne pas effacer/)).toBeInTheDocument();
    expect(screen.getByText(/Sur iPhone et iPad/)).toBeInTheDocument();
  });

  it('prévient quand le navigateur ne donne pas la place disponible', async () => {
    renderSettings([]);

    expect(await screen.findByText(/n'indique pas la place disponible/)).toBeInTheDocument();
    expect(screen.getByText(/peut effacer ces données/)).toBeInTheDocument();
  });

  it('est accessible depuis le menu', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    await user.click(screen.getByRole('link', { name: 'Réglages' }));

    expect(await screen.findByRole('heading', { name: 'Réglages' })).toBeInTheDocument();
  });
});
