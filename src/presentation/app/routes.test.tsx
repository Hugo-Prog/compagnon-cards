import { render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PoolNotFoundError } from '../../application/collection/pools';
import { makeServices } from '../../test/render-app';
import { FAN_CONTENT_NOTICE } from './Layout';
import { lazyPage } from './lazy-page';
import { RouteError } from './RouteError';
import { routes } from './routes';
import { ServicesProvider } from './services';

describe('écrans chargés à la demande', () => {
  it('ouvre un écran dont le code arrive après le premier rendu', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/guides'] });
    render(
      <ServicesProvider services={makeServices()}>
        <RouterProvider router={router} />
      </ServicesProvider>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Guides' })).toBeVisible();
    // Le menu et la mention de contenu de fan sont là aussi : celle du pied de page, et la
    // petite ligne du haut des cinq onglets.
    expect(screen.getByText(FAN_CONTENT_NOTICE)).toBeInTheDocument();
    expect(screen.getAllByText(/contenu de fan non officiel/)).toHaveLength(2);
  });

  it('montre le menu et « Chargement… » le temps que le code de l’écran arrive, sans avertissement', async () => {
    const avertissements = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const router = createMemoryRouter(routes, { initialEntries: ['/reglages?onglet=cartes'] });
    render(
      <ServicesProvider services={makeServices()}>
        <RouterProvider router={router} />
      </ServicesProvider>,
    );

    // Premier rendu, avant l'arrivée du code de l'écran : la page n'est pas vide.
    expect(screen.getByRole('status')).toHaveTextContent('Chargement…');
    expect(screen.getByRole('navigation', { name: 'Menu principal' })).toBeVisible();
    expect(screen.getByText(FAN_CONTENT_NOTICE)).toBeInTheDocument();

    expect(await screen.findByRole('heading', { level: 1, name: 'Réglages' })).toBeVisible();
    // Le routeur ne réclame plus d'élément d'attente (« No `HydrateFallback` element… »).
    expect(avertissements.mock.calls.flat().join(' ')).not.toContain('HydrateFallback');
    avertissements.mockRestore();
  });

  it.each([
    ['un onglet d’une extension', '/extensions/tst', true],
    ['la partie, en plein écran', '/partie', false],
    ['un scellé simulé, en plein écran', '/extensions/tst/scelle/lot-1', false],
  ])('patiente aussi à l’ouverture sur %s', (_nom, adresse, menu) => {
    const avertissements = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const router = createMemoryRouter(routes, { initialEntries: [adresse] });
    const { unmount } = render(
      <ServicesProvider services={makeServices()}>
        <RouterProvider router={router} />
      </ServicesProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Chargement…');
    expect(screen.queryAllByRole('navigation', { name: 'Menu principal' })).toHaveLength(
      menu ? 1 : 0,
    );
    expect(avertissements.mock.calls.flat().join(' ')).not.toContain('HydrateFallback');
    avertissements.mockRestore();
    unmount();
  });

  it('ouvre un scellé simulé en plein écran, sans le menu de l’appli', async () => {
    const services = makeServices();
    services.sealed.replay = (id) => Promise.reject(new PoolNotFoundError(id));
    const router = createMemoryRouter(routes, { initialEntries: ['/extensions/tst/scelle/lot-1'] });
    render(
      <ServicesProvider services={services}>
        <RouterProvider router={router} />
      </ServicesProvider>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Scellé simulé' })).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'Menu principal' })).not.toBeInTheDocument();
    // La mention courte de contenu de fan reste visible, comme sur l'écran de partie.
    expect(screen.getByText('Contenu de fan non officiel')).toBeInTheDocument();
  });

  it('propose de recharger l’appli quand le code d’un écran ne se charge pas', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failing = lazyPage(() => Promise.reject(new TypeError('module absent')), vi.fn(), null);
    const router = createMemoryRouter(
      [
        {
          element: <Outlet />,
          children: [{ errorElement: <RouteError />, children: [{ path: '/', lazy: failing }] }],
        },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByRole('heading', { name: 'Cet écran n’a pas pu s’ouvrir' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Recharger l’appli' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Revenir à la liste des extensions' })).toHaveAttribute(
      'href',
      '/',
    );
    vi.restoreAllMocks();
  });
});
