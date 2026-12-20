import { render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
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
