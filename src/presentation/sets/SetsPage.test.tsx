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

/** La ligne en petites capitales de l'en-tête, sans son pictogramme. */
const surtitre = () => document.querySelector('.bandeau__surtitre')?.textContent;

describe('SetsPage', () => {
  it('affiche le chargement, puis la liste triée par date', async () => {
    renderPage(() => Promise.resolve(result()));

    expect(screen.getByRole('status')).toHaveTextContent('Chargement des extensions');
    expect(await screen.findByText('2 extensions')).toBeInTheDocument();
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
    // La date de la liste se lit dans l'en-tête (elle n'a plus sa ligne sous la recherche).
    expect(surtitre()).toBe('2 extensions · à jour le 10/12/2026');
    expect(screen.queryByText(/Liste mise à jour/)).toBeNull();
  });

  it('porte l’en-tête commun des onglets : le titre de la page, et l’état de la liste', async () => {
    let arrive: (r: LoadSetsResult) => void = () => undefined;
    renderPage(() => new Promise((resolve) => (arrive = resolve)));
    // Dès le chargement, l'écran a son titre (un seul titre de niveau 1 dans la page).
    const titre = screen.getByRole('heading', { level: 1, name: 'Extensions' });
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([titre]);
    expect(titre.closest('header')).toHaveClass('bandeau--onglet', 'bandeau--court');
    expect(screen.getByRole('region', { name: 'Extensions' })).toContainElement(titre);
    expect(surtitre()).toBe('Chargement de la liste…');
    arrive(result());
    await screen.findByText('2 extensions');
    expect(surtitre()).toBe('2 extensions · à jour le 10/12/2026');
  });

  it('compte dans l’en-tête les extensions proposées, sans la recherche ni la case', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');
    await user.click(screen.getByRole('checkbox', { name: /Afficher toutes les extensions/ }));
    await user.type(screen.getByLabelText('Rechercher une extension'), 'aube');
    // Le compte de la liste suit la recherche ; celui de l'en-tête dit ce que l'appli propose.
    expect(screen.getByText('1 extension')).toBeInTheDocument();
    expect(surtitre()).toBe('2 extensions · à jour le 10/12/2026');
  });

  it('écrit « 1 extension » au singulier dans l’en-tête', async () => {
    renderPage(() => Promise.resolve(result({ sets: sets.slice(0, 1) })));
    await vi.waitFor(() => {
      expect(surtitre()).toBe('1 extension · à jour le 10/12/2026');
    });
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
    // L'en-tête le dit aussi, à la place de « à jour le ».
    expect(surtitre()).toBe('2 extensions · en cache du 10/12/2026');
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
    expect(surtitre()).toBe('Liste indisponible');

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
