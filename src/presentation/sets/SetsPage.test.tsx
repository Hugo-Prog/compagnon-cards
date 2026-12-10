import { render, screen, within } from '@testing-library/react';
import { SetsPage } from './SetsPage';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LoadSets, LoadSetsResult } from '../../application/sets/load-sets';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from './sets-store';

const sets = [
  makeSet({ code: 'anc', name: 'Ancienne Époque', releasedAt: '2019-05-03', cardCount: 1 }),
  makeSet({ code: 'nou', name: 'Nouvelle Aube', releasedAt: '2026-11-14', cardCount: 1234 }),
  makeSet({ code: 'num', name: 'Arène Numérique', digital: true, setType: 'alchemy' }),
];

function result(overrides: Partial<LoadSetsResult> = {}): LoadSetsResult {
  return { sets, fetchedAt: new Date(2026, 11, 10), source: 'network', ...overrides };
}

function renderPage(loadSets: LoadSets) {
  const setsStore = createSetsStore(loadSets);
  renderRoute('/', makeServices({ setsStore }));
  return setsStore;
}

const noms = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('.set-item__name')?.textContent);

describe('SetsPage', () => {
  it('affiche le chargement, puis la liste triée par date', async () => {
    renderPage(() => Promise.resolve(result()));

    expect(screen.getByRole('status')).toHaveTextContent('Chargement des extensions');
    expect(await screen.findByText('2 extensions')).toBeInTheDocument();
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
    expect(screen.getByText('Liste mise à jour le 10/12/2026.')).toBeInTheDocument();
  });

  it('affiche code, date et nombre de cartes', async () => {
    renderPage(() => Promise.resolve(result()));
    const item = (await screen.findByText('Nouvelle Aube')).closest('li');
    expect(item).toHaveTextContent('NOU · 14 novembre 2026 · 1 234 cartes');
  });

  it('cherche par nom sans tenir compte des accents', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');

    await user.type(screen.getByLabelText('Rechercher une extension'), 'epoque');

    expect(noms()).toEqual(['Ancienne Époque']);
    expect(screen.getByText('1 extension')).toBeInTheDocument();
  });

  it('indique quand aucune extension ne correspond', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');

    await user.type(screen.getByLabelText('Rechercher une extension'), 'dragon');
    expect(screen.getByText('Aucune extension ne correspond à « dragon ».')).toBeInTheDocument();
  });

  it('affiche toutes les extensions sur demande', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');

    await user.click(screen.getByRole('checkbox', { name: /Afficher toutes les extensions/ }));
    expect(screen.getByText('3 extensions')).toBeInTheDocument();
  });

  it('prévient quand la liste vient d’un cache périmé', async () => {
    renderPage(() => Promise.resolve(result({ source: 'stale-cache' })));
    expect(
      await screen.findByText(/Scryfall est injoignable : liste en cache du 10\/12\/2026/),
    ).toBeInTheDocument();
  });

  it('affiche une erreur et permet de réessayer', async () => {
    const user = userEvent.setup();
    const loadSets = vi
      .fn<LoadSets>()
      .mockRejectedValueOnce(new Error('hors ligne'))
      .mockResolvedValueOnce(result());
    renderPage(loadSets);

    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent('Impossible de charger la liste des extensions');

    await user.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('2 extensions')).toBeInTheDocument();
    expect(loadSets).toHaveBeenCalledTimes(2);
  });

  it('mène à la galerie de chaque extension', async () => {
    renderPage(() => Promise.resolve(result()));
    const lien = await screen.findByRole('link', { name: /Nouvelle Aube/ });
    expect(lien).toHaveAttribute('href', '/extensions/nou');
  });

  it('exige les services de l’appli', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<SetsPage />)).toThrow('ServicesProvider');
  });
});
