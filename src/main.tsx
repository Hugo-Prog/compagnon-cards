import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppServices } from './composition-root';
import { App } from './presentation/app/App';

const racine = document.getElementById('root');
if (!racine) {
  throw new Error('Élément #root introuvable dans index.html');
}

createRoot(racine).render(
  <StrictMode>
    <App services={createAppServices()} />
  </StrictMode>,
);
