import type { ReactNode } from 'react';

/** Mention exigée par la Politique des contenus de fans de Wizards. */
export const FAN_CONTENT_NOTICE =
  'Compagnon Cards est un contenu de fan non officiel autorisé dans le cadre de la Politique des contenus de fans. Ni approuvé, ni promu par Wizards. Certaines parties des matériaux utilisés sont la propriété de Wizards of the Coast. ©Wizards of the Coast LLC.';

/** Mise en page commune : en-tête, contenu, pied de page avec les mentions. */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="layout">
      <header className="layout__header">
        <h1>Compagnon Cards</h1>
        <p className="layout__tagline">Apprendre et s'entraîner au format limité</p>
      </header>
      <main className="layout__main">{children}</main>
      <footer className="layout__footer">
        <p>{FAN_CONTENT_NOTICE}</p>
        <p>
          Données des cartes et des extensions : Scryfall. Cette appli n'est ni produite ni soutenue
          par Scryfall.
        </p>
      </footer>
    </div>
  );
}
