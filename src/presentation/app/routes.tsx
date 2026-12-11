import type { RouteObject } from 'react-router';
import { CardPage } from '../cards/CardPage';
import { GalleryPage } from '../cards/GalleryPage';
import { SetsPage } from '../sets/SetsPage';
import { Layout } from './Layout';
import { NotFoundPage } from './NotFoundPage';

/** Écrans de l'appli et leurs adresses (après le « # » en ligne). */
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <SetsPage /> },
      { path: 'extensions/:code', element: <GalleryPage /> },
      { path: 'extensions/:code/cartes/:number', element: <CardPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
