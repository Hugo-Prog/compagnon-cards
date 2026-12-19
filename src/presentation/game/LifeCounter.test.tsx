import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeServices, renderRoute } from '../../test/render-app';

/** Le total d'un joueur, tel qu'un lecteur d'écran le lit : « Moi : 20 points de vie ». */
function total(nom: string, vie: number) {
  return screen.getByText(
    (_, el) =>
      el?.classList.contains('partie__vie') === true &&
      el.textContent === `${nom} : ${String(vie)} points de vie`,
  );
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('compteur de points de vie', () => {
  it('compte les points de vie des deux joueurs, avec leur historique, et annule', async () => {
    const user = userEvent.setup();
    renderRoute('/partie');
    const moi = screen.getByRole('region', { name: 'Moi' });
    const adversaire = screen.getByRole('region', { name: 'Adversaire' });
    expect(total('Moi', 20)).toBeInTheDocument();
    expect(within(moi).queryByRole('list')).not.toBeInTheDocument();

    await user.click(within(moi).getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    await user.click(within(moi).getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    await user.click(
      within(adversaire).getByRole('button', { name: 'Ajouter un point de vie : Adversaire' }),
    );
    await user.click(within(moi).getByRole('button', { name: 'Ajouter un point de vie : Moi' }));
    expect(total('Moi', 19)).toBeInTheDocument();
    expect(total('Adversaire', 21)).toBeInTheDocument();

    // L'historique de chaque moitié : l'ancien total barré, puis le changement.
    const suivi = within(moi).getByRole('list', { name: 'Derniers changements de Moi' });
    const lignes = within(suivi).getAllByRole('listitem');
    expect(lignes.map((l) => l.textContent)).toEqual(['20 −2', '18 +1']);

    await user.click(screen.getByRole('button', { name: 'Annuler +1 points de vie de Moi' }));
    expect(total('Moi', 18)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Annuler +1 points de vie de Adversaire' }),
    );
    await user.click(screen.getByRole('button', { name: 'Annuler −2 points de vie de Moi' }));
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
  });

  it('répète le pas avec un appui long, puis passe à la manche suivante', () => {
    vi.useFakeTimers();
    try {
      renderRoute('/partie');
      const moi = screen.getByRole('region', { name: 'Moi' });
      const retirer = within(moi).getByRole('button', { name: 'Retirer un point de vie : Moi' });

      // Un appui long : un premier pas après 450 ms, puis un toutes les 120 ms.
      fireEvent.pointerDown(retirer, { button: 0 });
      act(() => {
        vi.advanceTimersByTime(450 + 19 * 120);
      });
      fireEvent.pointerUp(retirer);
      // Le clic qui termine l'appui long ne compte pas un point de plus.
      fireEvent.click(retirer);
      expect(total('Moi', 0)).toBeInTheDocument();
      expect(within(moi).getByText('a perdu')).toBeInTheDocument();
      // Pas de score tant qu'aucune manche n'est gagnée.
      expect(screen.queryByText(/Manches gagnées/)).not.toBeInTheDocument();

      // Un autre bouton que le principal ne lance pas de répétition.
      fireEvent.pointerDown(retirer, { button: 2 });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      fireEvent.pointerUp(retirer);
      expect(total('Moi', 0)).toBeInTheDocument();

      // Le perdant lance la manche suivante : un point pour l'adversaire, tout le monde à 20.
      fireEvent.click(within(moi).getByRole('button', { name: 'Manche suivante' }));
      expect(screen.getByText('Manches gagnées : Moi 0, Adversaire 1')).toBeInTheDocument();
      expect(total('Moi', 20)).toBeInTheDocument();
      expect(within(moi).queryByText('a perdu')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('lance une pièce et des dés, au milieu de l’écran', async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Pile ou face' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pile !');
    expect(screen.getByRole('button', { name: 'Pile ! Fermer' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lancer un dé' }));
    expect(screen.getByRole('status')).toHaveTextContent('Dé : 2');
    // Toucher le résultat le referme.
    await user.click(screen.getByRole('button', { name: 'Dé : 2 Fermer' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(screen.getByRole('button', { name: 'Dé à 20 faces' }));
    expect(screen.getByRole('status')).toHaveTextContent('Dé à 20 faces : 5');
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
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
    await user.click(
      screen.getByRole('button', { name: 'Retirer un marqueur poison : Adversaire' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Ajouter un marqueur poison : Adversaire' }),
    );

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
    expect(total('Hugo', 20)).toBeInTheDocument();
    expect(within(historique).getByText("Aucun changement pour l'instant.")).toBeInTheDocument();

    // Fermer le menu : par son bouton, ou avec Échap.
    await user.click(within(menu).getByRole('button', { name: 'Fermer le menu' }));
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(screen.getByRole('checkbox', { name: /Marqueurs poison/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
  });

  it('met en fond l’illustration de l’extension de chaque joueur, choisie dans le menu', async () => {
    const user = userEvent.setup();
    renderRoute('/partie');
    const moi = screen.getByRole('region', { name: 'Moi' });
    const adversaire = screen.getByRole('region', { name: 'Adversaire' });
    expect(adversaire).not.toHaveAttribute('data-illustration');

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const [choixMoi, choixAdversaire] = screen.getAllByRole('combobox', {
      name: 'Extension de son deck',
    });
    if (!choixMoi || !choixAdversaire) throw new Error('choix absents');
    await user.selectOptions(choixAdversaire, 'cosmos');
    expect(adversaire).toHaveAttribute('data-illustration', 'cosmos');
    expect(adversaire.querySelector('.partie__illustration svg')).not.toBeNull();

    // Deux fois la même illustration : chaque dessin garde ses propres identifiants.
    await user.selectOptions(choixMoi, 'toile');
    await user.selectOptions(choixAdversaire, 'toile');
    expect(moi).toHaveAttribute('data-illustration', 'toile');
    const ids = [...document.querySelectorAll('.partie__illustration [id]')].map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);

    await user.selectOptions(choixAdversaire, '');
    expect(adversaire).not.toHaveAttribute('data-illustration');
    expect(adversaire.querySelector('.partie__illustration')).toBeNull();
  });

  it('met en fond l’image choisie sur l’appareil pour l’extension, puis reprend le dessin', async () => {
    const user = userEvent.setup();
    const revoke = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:fond-toile'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revoke, configurable: true });
    try {
      const services = makeServices();
      const premiere = renderRoute('/partie', services);
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      const [choixMoi] = screen.getAllByRole('combobox', { name: 'Extension de son deck' });
      if (!choixMoi) throw new Error('choix absent');
      // Sans extension à ambiance, pas d'image à choisir.
      expect(screen.queryByLabelText('Choisir une image sur l’appareil')).not.toBeInTheDocument();
      await user.selectOptions(choixMoi, 'toile');
      expect(screen.getByRole('region', { name: 'Moi' })).toHaveAttribute('data-fond', 'dessin');

      // Importer ouvre le recadrage, sur l'extension du joueur ; « Annuler » ne garde rien.
      const fichier = new File(['pixels'], 'fond.png', { type: 'image/png' });
      await user.upload(screen.getByLabelText('Choisir une image sur l’appareil'), fichier);
      let recadrage = screen.getByRole('dialog', { name: "Recadrer l'image" });
      await user.click(within(recadrage).getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await expect(services.backgroundImages.load('toile')).resolves.toBeUndefined();

      await user.upload(screen.getByLabelText('Choisir une image sur l’appareil'), fichier);
      recadrage = screen.getByRole('dialog', { name: "Recadrer l'image" });
      expect(within(recadrage).getByRole('combobox', { name: 'Extension' })).toHaveValue('toile');
      expect(within(recadrage).getByRole('slider', { name: 'Zoom' })).toBeDisabled();
      await user.click(within(recadrage).getByRole('button', { name: 'Enregistrer' }));
      expect(
        await screen.findByText(
          'Image gardée pour Marvel’s Spider-Man et les feuilles Marvel, sur cet appareil.',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      const moi = screen.getByRole('region', { name: 'Moi' });
      expect(moi).toHaveAttribute('data-fond', 'image');
      expect(moi.querySelector('.partie__illustration img')).toHaveAttribute(
        'src',
        'blob:fond-toile',
      );

      // Revenir sur l'écran : l'image est relue depuis l'appareil.
      premiere.unmount();
      expect(revoke).toHaveBeenCalledWith('blob:fond-toile');
      renderRoute('/partie', services);
      await vi.waitFor(() => {
        expect(screen.getByRole('region', { name: 'Moi' })).toHaveAttribute('data-fond', 'image');
      });

      // « Reprendre le dessin » retire l'image.
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      await user.click(screen.getByRole('button', { name: 'Reprendre le dessin' }));
      await vi.waitFor(() => {
        expect(screen.getByRole('region', { name: 'Moi' })).toHaveAttribute('data-fond', 'dessin');
      });
      await expect(services.backgroundImages.load('toile')).resolves.toBeUndefined();

      // Une image peut être rangée sous une autre extension que celle du joueur.
      await user.upload(screen.getByLabelText('Choisir une image sur l’appareil'), fichier);
      recadrage = screen.getByRole('dialog', { name: "Recadrer l'image" });
      await user.selectOptions(
        within(recadrage).getByRole('combobox', { name: 'Extension' }),
        'cosmos',
      );
      await user.click(within(recadrage).getByRole('button', { name: 'Enregistrer' }));
      expect(
        await screen.findByText('Image gardée pour Star Trek, sur cet appareil.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Moi' })).toHaveAttribute('data-fond', 'dessin');
      await expect(services.backgroundImages.load('cosmos')).resolves.toBeDefined();
    } finally {
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('garde la partie en cours sur l’appareil', async () => {
    const user = userEvent.setup();
    const premier = renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Ajouter un point de vie : Moi' }));
    premier.unmount();
    renderRoute('/partie');
    expect(total('Moi', 21)).toBeInTheDocument();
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
