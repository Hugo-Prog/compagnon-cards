import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../../test/render-app';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('compteur de points de vie', () => {
  it('compte les points de vie des deux joueurs, ±1 et ±5, et annule', async () => {
    const user = userEvent.setup();
    renderRoute('/partie');
    const moi = screen.getByRole('region', { name: 'Moi' });
    const adversaire = screen.getByRole('region', { name: 'Adversaire' });
    expect(within(moi).getByText('20')).toBeInTheDocument();

    await user.click(within(moi).getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    await user.click(within(moi).getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    await user.click(
      within(adversaire).getByRole('button', { name: 'Ajouter 5 points de vie : Adversaire' }),
    );
    expect(within(moi).getByText('18')).toBeInTheDocument();
    expect(within(adversaire).getByText('25')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Annuler +5 points de vie de Adversaire' }),
    );
    expect(within(adversaire).getByText('20')).toBeInTheDocument();

    await user.click(within(moi).getByRole('button', { name: 'Retirer 5 points de vie : Moi' }));
    await user.click(within(moi).getByRole('button', { name: 'Retirer 5 points de vie : Moi' }));
    await user.click(within(moi).getByRole('button', { name: 'Retirer 5 points de vie : Moi' }));
    expect(within(moi).getByText('3')).toBeInTheDocument();
    await user.click(within(moi).getByRole('button', { name: 'Retirer 5 points de vie : Moi' }));
    expect(within(moi).getByText('a perdu')).toBeInTheDocument();
  });

  it('lance une pièce et des dés', async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Pile ou face' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pile !');
    await user.click(screen.getByRole('button', { name: 'Dé' }));
    expect(screen.getByRole('status')).toHaveTextContent('Dé : 2');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(screen.getByRole('button', { name: 'Dé à 20 faces' }));
    expect(screen.getByRole('status')).toHaveTextContent('Dé à 20 faces : 5');
  });

  it('offre poison, personnalisation, historique et nouvelle partie dans le menu', async () => {
    const user = userEvent.setup();
    renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const menu = screen.getByRole('region', { name: 'Menu de la partie' });

    // Poison : affiché seulement quand on le demande.
    expect(screen.queryByText('Poison 0')).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('checkbox', { name: /Marqueurs poison/ }));
    await user.click(
      screen.getByRole('button', { name: 'Ajouter un marqueur poison : Adversaire' }),
    );
    expect(screen.getByText('Poison 1')).toBeInTheDocument();

    // Nom et couleur d'un côté.
    const [nomMoi] = within(menu).getAllByLabelText('Nom');
    if (!nomMoi) throw new Error('champ absent');
    await user.clear(nomMoi);
    await user.type(nomMoi, 'Hugo');
    expect(screen.getByRole('region', { name: 'Hugo' })).toBeInTheDocument();
    const couleurs = within(menu).getByRole('group', { name: 'Couleur de Hugo' });
    await user.click(within(couleurs).getByRole('button', { name: 'Vert' }));
    expect(within(couleurs).getByRole('button', { name: 'Vert' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Historique.
    const historique = within(menu).getByRole('region', { name: 'Historique' });
    expect(historique).toHaveTextContent('Hugo : −1 points de vie');
    expect(historique).toHaveTextContent('Adversaire : +1 poison');

    // Nouvelle partie, après confirmation ; la personnalisation reste.
    await user.click(within(menu).getByRole('button', { name: 'Nouvelle partie' }));
    await user.click(within(menu).getByRole('button', { name: 'Oui, nouvelle partie' }));
    expect(
      within(screen.getByRole('region', { name: 'Hugo' })).getByText('20'),
    ).toBeInTheDocument();
    expect(within(historique).getByText("Aucun changement pour l'instant.")).toBeInTheDocument();

    // Fermer le menu : par son bouton, ou avec Échap.
    await user.click(within(menu).getByRole('button', { name: 'Fermer le menu' }));
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(screen.getByRole('checkbox', { name: /Marqueurs poison/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
  });

  it('garde la partie en cours sur l’appareil', async () => {
    const user = userEvent.setup();
    const premier = renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Ajouter un point de vie : Moi' }));
    premier.unmount();
    renderRoute('/partie');
    expect(within(screen.getByRole('region', { name: 'Moi' })).getByText('21')).toBeInTheDocument();
  });

  it('s’ouvre depuis les guides', async () => {
    const user = userEvent.setup();
    renderRoute('/guides');
    await user.click(screen.getByRole('link', { name: /Compteur de points de vie/ }));
    expect(screen.getByRole('region', { name: 'Moi' })).toBeInTheDocument();
  });

  it('garde l’écran allumé pendant la partie, et le rend en partant', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    const vue = renderRoute('/partie');
    await vi.waitFor(() => {
      expect(request).toHaveBeenCalledWith('screen');
    });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(request).toHaveBeenCalledTimes(2);
    vue.unmount();
    await vi.waitFor(() => {
      expect(release).toHaveBeenCalled();
    });
    Reflect.deleteProperty(navigator, 'wakeLock');
  });
});
