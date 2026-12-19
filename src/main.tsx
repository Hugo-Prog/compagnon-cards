import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppServices } from './composition-root';
import { App } from './presentation/app/App';
import { applyAppearance } from './presentation/app/appearance';

const racine = document.getElementById('root');
if (!racine) {
  throw new Error('Élément #root introuvable dans index.html');
}

// Thème et animations choisis dans les Réglages, posés avant le premier affichage.
applyAppearance();

createRoot(racine).render(
  <StrictMode>
    <App services={createAppServices()} />
  </StrictMode>,
);
