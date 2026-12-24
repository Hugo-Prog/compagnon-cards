import { useState } from 'react';
import { createHashRouter, RouterProvider } from 'react-router';
import { routes } from './routes';
import { ServicesProvider, type AppServices } from './services';
import './themes.css';
import './styles.css';
import './arcane.css';
import './reglages.css';
import './chargement.css';
import './onglets.css';
import './extensions.css';

export interface AppProps {
  services: AppServices;
}

/**
 * Racine de l'interface. Routeur en mode « hash » (…/#/extensions/fdn) : GitHub Pages
 * ne sert qu'index.html, et tout ce qui suit le « # » reste dans le navigateur.
 */
export function App({ services }: AppProps) {
  const [router] = useState(() => createHashRouter(routes));
  return (
    <ServicesProvider services={services}>
      <RouterProvider router={router} />
    </ServicesProvider>
  );
}
