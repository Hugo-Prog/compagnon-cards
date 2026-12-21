import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { LoadSetCards, LoadSetCardsResult } from '../../application/cards/load-set-cards';
import type { Card } from '../../domain/cards/card';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { routes } from '../app/routes';
import { ServicesProvider } from '../app/services';
import { createSetsStore } from '../sets/sets-store';
import { createCardsStore } from './cards-store';

/** Images fictives d'une carte ou d'une face. */
const images = (id: string) => ({
  small: `https://cards.example.test/small/${id}.jpg`,
  normal: `https://cards.example.test/normal/${id}.jpg`,
  artCrop: `https://cards.example.test/art_crop/${id}.jpg`,
});

const histoire = [
  makeCard({
    id: 'h1',
    collectorNumber: '1',
    lang: 'fr',
    name: 'Fateful Duel',
    printedName: 'Duel fatidique',
    artist: 'Artiste Fictif',
    images: images('h1'),
    storySpotlight: true,
  }),
  makeCard({
    id: 'h2',
    collectorNumber: '2',
    name: 'Day // Night',
    artist: 'Autre Artiste',
    layout: 'transform',
    images: undefined,
    faces: [
      { name: 'Day', printedName: 'Jour', typeLine: 'Creature', images: images('h2-recto') },
      { name: 'Night', printedName: 'Nuit', typeLine: 'Creature', images: images('h2-verso') },
    ],
    storySpotlight: true,
  }),
  makeCard({ id: 'h3', collectorNumber: '3', name: 'Plain Bear', storySpotlight: false }),
];

function result(cards: Card[], overrides: Partial<LoadSetCardsResult> = {}): LoadSetCardsResult {
  return { cards, fetchedAt: new Date(2026, 11, 10), source: 'network', ...overrides };
}

function services(loadSetCards: LoadSetCards) {
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  return makeServices({ cardsStore: createCardsStore(loadSetCards), setsStore });
}

const renderStory = (loadSetCards: LoadSetCards) =>
  renderRoute('/extensions/TST/histoire', services(loadSetCards));

describe('StoryCardsPage', () => {
  it('montre seulement les cartes de l’histoire, entières, avec leur illustrateur', async () => {
    renderStory(() => Promise.resolve(result(histoire)));

    expect(await screen.findByRole('heading', { name: 'Cartes de l’histoire' })).toBeVisible();
    expect(screen.getByText('2 cartes trouvées')).toBeVisible();
    const grille = within(screen.getByRole('list'));
    expect(grille.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('Plain Bear')).not.toBeInTheDocument();

    // Carte entière, au format « normal », sous son nom affiché.
    expect(grille.getByRole('img', { name: 'Duel fatidique' })).toHaveAttribute(
      'src',
      'https://cards.example.test/normal/h1.jpg',
    );
    expect(grille.getByText('Illustration : Artiste Fictif')).toBeVisible();
    // Une recto verso montre ses deux faces.
    expect(grille.getByRole('img', { name: 'Jour' })).toHaveAttribute(
      'src',
      'https://cards.example.test/normal/h2-recto.jpg',
    );
    expect(grille.getByRole('img', { name: 'Nuit' })).toHaveAttribute(
      'src',
      'https://cards.example.test/normal/h2-verso.jpg',
    );
    expect(grille.getByText('Illustration : Autre Artiste')).toBeVisible();
    // L'onglet Galerie reste actif : on vient de la galerie.
    const onglets = within(screen.getByRole('navigation', { name: 'Sections de l’extension' }));
    expect(onglets.getByRole('link', { name: 'Galerie' })).toHaveAttribute('aria-current', 'page');
  });

  it('ouvre la fiche d’une carte, et « Retour » ramène à l’écran', async () => {
    const user = userEvent.setup();
    const { router } = renderStory(() => Promise.resolve(result(histoire)));
    await user.click(await screen.findByRole('img', { name: 'Duel fatidique' }));

    expect(router.state.location.pathname).toBe('/extensions/tst/cartes/1');
    expect(await screen.findByRole('heading', { name: 'Duel fatidique' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: '← Retour' }));
    // L'adresse de départ, telle qu'elle a été tapée.
    expect(router.state.location.pathname).toBe('/extensions/TST/histoire');
    expect(await screen.findByText('2 cartes trouvées')).toBeVisible();
  });

  it('le dit quand aucune carte n’est marquée', async () => {
    renderStory(() => Promise.resolve(result([histoire[2] ?? makeCard()])));
    expect(
      await screen.findByText(
        'Aucune carte de cette extension n’est marquée comme moment de l’histoire.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('écrit « 1 carte trouvée » au singulier', async () => {
    renderStory(() => Promise.resolve(result([histoire[0] ?? makeCard()])));
    expect(await screen.findByText('1 carte trouvée')).toBeVisible();
  });

  it('propose de recharger des cartes gardées avant le marquage', async () => {
    const user = userEvent.setup();
    const anciennes = [makeCard({ id: 'v1' }), makeCard({ id: 'v2', collectorNumber: '2' })];
    const load = vi
      .fn<LoadSetCards>()
      .mockResolvedValueOnce(result(anciennes, { source: 'stale-cache' }))
      .mockResolvedValueOnce(result(histoire));
    renderStory(load);

    expect(await screen.findByText(/datent d’avant ce marquage/)).toBeVisible();
    expect(screen.queryByText(/trouvée/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Recharger les cartes de l’extension' }));

    expect(await screen.findByText('2 cartes trouvées')).toBeVisible();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('dit que Scryfall est injoignable si le rechargement n’a rien changé', async () => {
    const user = userEvent.setup();
    const anciennes = [makeCard({ id: 'v1' })];
    const load = vi
      .fn<LoadSetCards>()
      .mockResolvedValue(result(anciennes, { source: 'stale-cache' }));
    renderStory(load);

    await user.click(
      await screen.findByRole('button', { name: 'Recharger les cartes de l’extension' }),
    );
    expect(await screen.findByText(/Scryfall est injoignable/)).toBeVisible();
    expect(screen.getByText(/datent d’avant ce marquage/)).toBeVisible();
    // Le bouton a bien redemandé les cartes : premier chargement, puis rechargement.
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('montre l’erreur de chargement avec « Réessayer »', async () => {
    renderStory(() => Promise.reject(new Error('réseau')));
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeVisible();
  });

  it('montre une carte sans image par son nom', async () => {
    renderStory(() =>
      Promise.resolve(
        result([makeCard({ id: 's1', name: 'Faceless', images: undefined, storySpotlight: true })]),
      ),
    );
    const grille = within(await screen.findByRole('list'));
    expect(grille.getAllByText('Faceless')).toHaveLength(2);
    expect(grille.getByText('Illustration : Artiste Fictif')).toBeVisible();
  });

  it('s’ouvre à la demande depuis l’adresse de l’extension', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/extensions/tst/histoire'] });
    render(
      <ServicesProvider services={services(() => Promise.resolve(result(histoire)))}>
        <RouterProvider router={router} />
      </ServicesProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Cartes de l’histoire' })).toBeVisible();
  });
});

describe('lien de la galerie vers les cartes de l’histoire', () => {
  const renderGallery = (cards: Card[]) =>
    renderRoute(
      '/extensions/tst',
      services(() => Promise.resolve(result(cards))),
    );

  it('donne leur nombre et mène à l’écran', async () => {
    const user = userEvent.setup();
    const { router } = renderGallery(histoire);
    await user.click(await screen.findByRole('link', { name: 'Cartes de l’histoire (2)' }));
    expect(router.state.location.pathname).toBe('/extensions/tst/histoire');
    expect(await screen.findByText('2 cartes trouvées')).toBeVisible();
  });

  it('reste visible avec « (0) » s’il n’y en a aucune, pour pouvoir vérifier', async () => {
    renderGallery([makeCard({ storySpotlight: false })]);
    await screen.findByText('1 carte sur 1');
    expect(screen.getByRole('link', { name: 'Cartes de l’histoire (0)' })).toBeVisible();
  });

  it('reste visible, sans nombre, pour des cartes gardées avant le marquage', async () => {
    renderGallery([makeCard()]);
    expect(await screen.findByRole('link', { name: 'Cartes de l’histoire' })).toBeVisible();
  });
});
