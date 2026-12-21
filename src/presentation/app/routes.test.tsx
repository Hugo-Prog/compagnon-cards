import { render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PoolNotFoundError } from '../../application/collection/pools';
import { makeServices } from '../../test/render-app';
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
    expect(await screen.findByRole('heading', { level: 2, name: 'Guides' })).toBeVisible();
    // Le menu et la mention de contenu de fan sont là aussi.
    expect(screen.getByText(/contenu de fan non officiel/)).toBeInTheDocument();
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
