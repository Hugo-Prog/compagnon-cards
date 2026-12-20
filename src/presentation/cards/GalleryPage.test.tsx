import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LoadSetCards, LoadSetCardsResult } from '../../application/cards/load-set-cards';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import { createCardsStore } from './cards-store';

const cartes = [
  makeCard({
    id: 'c1',
    collectorNumber: '1',
    lang: 'fr',
    name: 'Test Bear',
    printedName: 'Ours de test',
  }),
  makeCard({
    id: 'c2',
    collectorNumber: '2',
    name: 'Bolt',
    colors: ['R'],
    rarity: 'rare',
    typeLine: 'Instant',
  }),
  makeCard({ id: 'c3', collectorNumber: '3', name: 'Faceless', images: undefined }),
];

function result(overrides: Partial<LoadSetCardsResult> = {}): LoadSetCardsResult {
  return { cards: cartes, fetchedAt: new Date(2026, 11, 10), source: 'network', ...overrides };
}

function renderGallery(loadSetCards: LoadSetCards) {
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  return renderRoute(
    '/extensions/TST',
    makeServices({ cardsStore: createCardsStore(loadSetCards), setsStore }),
  );
}

const nomsVisibles = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((li) => li.textContent || li.querySelector('img')?.getAttribute('alt'));

describe('GalleryPage', () => {
  it('charge les cartes de l’extension et affiche son nom', async () => {
    const load = vi.fn<LoadSetCards>(() => Promise.resolve(result()));
    renderGallery(load);

    expect(screen.getByRole('status')).toHaveTextContent('Chargement des cartes');
    expect(await screen.findByText('3 cartes sur 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Terres de Test' })).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith('tst');
  });

  it('affiche les images, un badge pour les cartes en anglais, et mène aux fiches', async () => {
    renderGallery(() => Promise.resolve(result()));
    const ours = await screen.findByRole('img', { name: 'Ours de test' });
    expect(ours).toHaveAttribute('src', cartes[0]?.images?.small);
    expect(ours.closest('a')).toHaveAttribute('href', '/extensions/tst/cartes/1');
    expect(ours.closest('a')).not.toHaveTextContent('EN');
    expect(screen.getByRole('img', { name: 'Bolt' }).closest('a')).toHaveTextContent('EN');
    expect(screen.getByText('Faceless')).toBeInTheDocument();
  });

  it('combine les filtres, puis les efface', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    // La loupe du bandeau déplie la recherche ; l'entonnoir, ses filtres.
    await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Filtres' }));

    await user.click(screen.getByRole('checkbox', { name: 'Rouge' }));
    expect(screen.getByText('1 carte sur 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtres (1 actif)' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('checkbox', { name: 'Créature' }));
    expect(screen.getByText('Aucune carte ne correspond à ces filtres.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(screen.getByText('3 cartes sur 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).not.toBeInTheDocument();
  });

  it('cherche par nom français ou anglais, et filtre par rareté et coût', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
    await user.click(screen.getByRole('button', { name: 'Filtres' }));

    await user.type(screen.getByLabelText('Rechercher une carte'), 'ours');
    expect(screen.getByText('1 carte sur 3')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Rechercher une carte'));

    await user.click(screen.getByRole('checkbox', { name: 'Rare' }));
    await user.click(screen.getByRole('checkbox', { name: 'Coût 2' }));
    expect(nomsVisibles()).toEqual(['EN']);
    await user.click(screen.getByRole('checkbox', { name: 'Coût 2' }));
    expect(screen.getByText('1 carte sur 3')).toBeInTheDocument();
  });

  it('prévient quand les cartes viennent d’un cache périmé', async () => {
    renderGallery(() => Promise.resolve(result({ source: 'stale-cache' })));
    expect(await screen.findByText(/cartes en cache du 10\/12\/2026/)).toBeInTheDocument();
  });

  it('affiche une erreur et permet de réessayer', async () => {
    const user = userEvent.setup();
    const load = vi
      .fn<LoadSetCards>()
      .mockRejectedValueOnce(new Error('hors ligne'))
      .mockResolvedValueOnce(result());
    renderGallery(load);

    const alerte = await screen.findByRole('alert');
    await user.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('3 cartes sur 3')).toBeInTheDocument();
  });
});
