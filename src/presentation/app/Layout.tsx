import { useEffect } from 'react';
import { Link, Outlet, ScrollRestoration } from 'react-router';
import { useServices } from './services';

/** Mention exigée par la Politique des contenus de fans de Wizards. */
export const FAN_CONTENT_NOTICE =
  'Compagnon Cards est un contenu de fan non officiel autorisé dans le cadre de la Politique des contenus de fans. Ni approuvé, ni promu par Wizards. Certaines parties des matériaux utilisés sont la propriété de Wizards of the Coast. ©Wizards of the Coast LLC.';

/** Mise en page commune : en-tête, écran courant, pied de page avec les mentions. */
export function Layout() {
  const { symbolsStore, offlineStore, collectionStore, decksStore } = useServices();

  // Icônes de mana, extensions gardées hors ligne, lots de cartes et decks gardés servent sur
  // plusieurs écrans : on les charge une fois.
  useEffect(() => {
    void symbolsStore.getState().load();
    void offlineStore.getState().refresh();
    void collectionStore.getState().load();
    void decksStore.getState().load();
  }, [symbolsStore, offlineStore, collectionStore, decksStore]);

  return (
    <div className="layout">
      <header className="layout__header">
        <h1>
          <Link to="/" className="layout__home">
            Compagnon Cards
          </Link>
        </h1>
        <p className="layout__tagline">Apprendre et s'entraîner au format limité</p>
        <nav aria-label="Menu principal" className="layout__nav">
          <Link to="/reglages">Réglages</Link>
        </nav>
      </header>
      <main className="layout__main">
        <Outlet />
      </main>
      <footer className="layout__footer">
        <p>{FAN_CONTENT_NOTICE}</p>
        <p>
          Données et images des cartes : Scryfall. Cette appli n'est ni produite ni soutenue par
          Scryfall. Les images restent la propriété de leurs auteurs et de Wizards of the Coast.
        </p>
      </footer>
      <ScrollRestoration />
    </div>
  );
}
