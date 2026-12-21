import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { OfflineOverview } from '../../application/offline/get-offline-overview';
import type { OfflineSet } from '../../domain/offline/offline-set';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { DEFAULT_APPEARANCE, setAppearance } from '../app/appearance';
import { createSetsStore } from '../sets/sets-store';
import { createOfflineStore } from './offline-store';
import type { SetStyle, SetStyleSheet } from '../../domain/sets/set-style';

const style = (
  id: string,
  label: string,
  tone: SetStyle['tone'],
  background: string,
): SetStyle => ({
  id,
  label,
  tone,
  gradient: [20, 30, 90],
  background,
  title: tone === 'clair' ? '#000000' : '#ffffff',
  accent: '#3f86d8',
});
const FICHES: Record<string, SetStyleSheet> = {
  tst: {
    set: 'tst',
    version: 1,
    representatives: [],
    styles: [
      style('menu', 'Menu de jeu', 'sombre', '#050a24'),
      style('clair', 'Logo blanc', 'clair', '#ffffff'),
    ],
  },
};

const gardee = (set: string, bytes: number): OfflineSet => ({
  set,
  downloadedAt: new Date(2026, 11, 11),
  imageCount: 600,
  bytes,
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
  return renderRoute('/reglages', makeServices({ offlineStore, setsStore, setStyles: FICHES }));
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
    await user.click(screen.getByRole('radio', { name: /Réduites/ }));

    const root = document.documentElement;
    expect(screen.getByRole('radio', { name: /^Clair/ })).toBeChecked();
    expect(root.dataset.mode).toBe('clair');
    expect(root.dataset.motion).toBe('reduites');

    await user.click(screen.getByRole('radio', { name: /Classique partout/ }));
    expect(root.dataset.ambiance).toBe('classique');
  });

  it('choisit le style d’une extension pour toute l’appli, dans la fenêtre des aperçus', async () => {
    const user = userEvent.setup();
    renderSettings([]);
    const root = document.documentElement;

    // Aucun style encore choisi : cocher l'option ouvre la fenêtre.
    await user.click(await screen.findByRole('radio', { name: /Celle d’une extension, partout/ }));
    const fenetre = screen.getByRole('dialog', { name: 'L’ambiance d’une extension' });
    expect(within(fenetre).getAllByRole('button', { pressed: false })).toHaveLength(1);
    await user.click(
      within(fenetre).getByRole('button', { name: 'Terres de Test : Logo blanc, clair' }),
    );
    await user.click(
      within(fenetre).getByRole('button', { name: 'Appliquer Terres de Test partout' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Celle d’une extension, partout/ })).toBeChecked();
    expect(screen.getByText(/choisie : Terres de Test · Logo blanc \(clair\)/)).toBeVisible();
    expect(root.style.getPropertyValue('--fond')).toBe('#ffffff');
    // Le style est clair : le mode suit, grisé, et la phrase dit comment revenir au sombre.
    expect(screen.getByRole('radio', { name: /^Sombre/ })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(/revenir au sombre/);

    // Changer pour le style sombre de la même extension ; Échap ferme sans changer.
    await user.click(screen.getByRole('button', { name: 'Changer' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Changer' }));
    await user.click(screen.getByRole('button', { name: 'Terres de Test : Menu de jeu, sombre' }));
    await user.click(screen.getByRole('button', { name: 'Appliquer Terres de Test partout' }));
    expect(root.style.getPropertyValue('--fond')).toBe('#050a24');
    expect(root.dataset.mode).toBe('sombre');

    // Classique partout : le style s'en va, le mode répond de nouveau.
    await user.click(screen.getByRole('radio', { name: /Classique partout/ }));
    expect(root.style.getPropertyValue('--fond')).toBe('');
    expect(screen.getByRole('radio', { name: /^Sombre/ })).toBeEnabled();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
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
