import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnavailableSetError } from '../../application/cards/load-set-cards';
import type { Card } from '../../domain/cards/card';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { CARDS_ERROR_MESSAGE, createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { reloadFavorites } from '../backdrop/backdrop-favorites';

/** Images fictives d'une carte, reconnaissables à son identifiant. */
const imagesOf = (id: string) => ({
  small: `https://cards.example.test/small/${id}.jpg`,
  normal: `https://cards.example.test/normal/${id}.jpg`,
  artCrop: `https://cards.example.test/art_crop/${id}.jpg`,
});

/** Une extension classique, puis Spider-Man et Star Trek (Universes Beyond), avec leurs cartes. */
const SETS = [
  makeSet({ code: 'tst', name: 'Extension de test' }),
  makeSet({ code: 'spm', name: 'Marvel’s Spider-Man' }),
  makeSet({ code: 'stk', name: 'Star Trek' }),
];
const CARDS: Record<string, Card[]> = {
  tst: [
    makeCard({
      id: 't1',
      collectorNumber: '1',
      name: 'Ourse des bois',
      artist: 'Artiste Un',
      images: imagesOf('t1'),
    }),
    makeCard({
      id: 't2',
      collectorNumber: '2',
      name: 'Elfe guetteuse',
      artist: 'Artiste Deux',
      images: imagesOf('t2'),
    }),
  ],
  // Artiste inconnu : la carte est montrée entière, en vedette.
  spm: [
    makeCard({
      id: 's1',
      set: 'spm',
      name: 'Héros masqué',
      artist: undefined,
      images: imagesOf('s1'),
    }),
  ],
  stk: [
    makeCard({
      id: 'k1',
      set: 'stk',
      name: 'Capitaine fictif',
      artist: 'Artiste Trois',
      images: imagesOf('k1'),
    }),
  ],
};

function partieServices(cards: Record<string, Card[]> = CARDS) {
  return makeServices({
    setsStore: createSetsStore(() =>
      Promise.resolve({ sets: SETS, fetchedAt: new Date(), source: 'cache' }),
    ),
    cardsStore: createCardsStore((code) =>
      Promise.resolve({ cards: cards[code] ?? [], fetchedAt: new Date(), source: 'cache' }),
    ),
  });
}

/**
 * Ouvre les réglages d'un joueur (depuis la partie ou depuis l'accueil du menu) et rend la liste
 * de ses extensions, une fois les extensions chargées.
 */
async function openSide(user: ReturnType<typeof userEvent.setup>, reglages: string) {
  if (!screen.queryByRole('region', { name: 'Menu de la partie' })) {
    await user.click(screen.getByRole('button', { name: 'Menu' }));
  }
  const retour = screen.queryByRole('button', { name: 'Retour au menu de la partie' });
  if (retour) await user.click(retour);
  await user.click(screen.getByRole('button', { name: reglages }));
  await screen.findByRole('option', { name: 'Star Trek' });
  return screen.getByRole('combobox', { name: 'Extension de son deck' });
}

/**
 * Un écran en portrait, comme un téléphone : le menu se pose sur une moitié au lieu de se ranger
 * en colonne (jsdom simule un écran de 1024 × 768, en paysage).
 */
function portrait() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
}

/** Le titre de la vue du menu ouverte. */
const menuTitle = () =>
  within(screen.getByRole('region', { name: 'Menu de la partie' })).getByRole('heading', {
    level: 2,
  });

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
  reloadFavorites();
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
    await user.click(screen.getByRole('button', { name: 'Annuler +1 points de vie d’Adversaire' }));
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
    portrait();
    renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    const bouton = screen.getByRole('button', { name: 'Menu' });
    expect(bouton).toHaveAttribute('aria-expanded', 'false');
    await user.click(bouton);
    expect(bouton).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('region', { name: 'Menu de la partie' });
    expect(bouton).toHaveAttribute('aria-controls', menu.id);
    // Le titre de la vue prend le focus, pour les lecteurs d'écran et le clavier.
    expect(menuTitle()).toHaveTextContent('Partie');
    expect(menuTitle()).toHaveFocus();
    // Le menu recouvre la moitié d'en face : elle ne réagit plus, le joueur du bas joue toujours.
    expect(menu).toHaveClass('partie__menu--haut');
    expect(screen.getByRole('region', { name: 'Adversaire' })).toHaveAttribute('inert');
    expect(screen.getByRole('region', { name: 'Moi' })).not.toHaveAttribute('inert');

    // Poison : affiché seulement quand on le demande.
    expect(screen.queryByText('Poison 0')).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('checkbox', { name: /Marqueurs poison/ }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un marqueur poison : Moi' }));
    expect(screen.getByText('Poison 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retirer un marqueur poison : Moi' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un marqueur poison : Moi' }));

    // Nom et couleur, dans les réglages du joueur.
    await user.click(within(menu).getByRole('button', { name: 'Réglages de Moi' }));
    expect(menuTitle()).toHaveTextContent('Moi');
    expect(menuTitle()).toHaveFocus();
    const nom = within(menu).getByRole('textbox', { name: 'Nom' });
    await user.clear(nom);
    await user.type(nom, 'Hugo');
    expect(screen.getByRole('region', { name: 'Hugo' })).toBeInTheDocument();
    const couleurs = within(menu).getByRole('group', { name: 'Couleur de Hugo' });
    await user.click(within(couleurs).getByRole('button', { name: 'Vert' }));
    expect(within(couleurs).getByRole('button', { name: 'Vert' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(menu).getByRole('button', { name: 'Retour au menu de la partie' }));
    expect(within(menu).getByRole('button', { name: 'Réglages de Hugo' })).toHaveTextContent(
      'Couleur seule',
    );

    // Historique, replié pour gagner de la place.
    const historique = within(menu)
      .getByText(/^Historique \(\d+\)$/)
      .closest('details');
    if (!historique) throw new Error('historique absent');
    expect(historique).toHaveTextContent('Historique (2)');
    expect(historique).toHaveTextContent('Hugo : −1 points de vie');
    expect(historique).toHaveTextContent('Hugo : +1 poison');

    // Nouvelle partie, après confirmation ; la personnalisation reste. Le focus va à « Non »,
    // puis revient à « Nouvelle partie » : il ne se perd pas dans la page.
    await user.click(within(menu).getByRole('button', { name: 'Nouvelle partie' }));
    expect(within(menu).getByRole('group', { name: /Tout reprendre à zéro/ })).toBeVisible();
    expect(within(menu).getByRole('button', { name: 'Non' })).toHaveFocus();
    await user.click(within(menu).getByRole('button', { name: 'Non' }));
    expect(within(menu).getByRole('button', { name: 'Nouvelle partie' })).toHaveFocus();
    await user.click(within(menu).getByRole('button', { name: 'Nouvelle partie' }));
    await user.click(within(menu).getByRole('button', { name: 'Oui, nouvelle partie' }));
    expect(within(menu).getByRole('button', { name: 'Nouvelle partie' })).toHaveFocus();
    expect(total('Hugo', 20)).toBeInTheDocument();
    expect(within(historique).getByText("Aucun changement pour l'instant.")).toBeInTheDocument();
    // La mention de contenu de fan reste visible, en entier dans le menu, en bref dans le bandeau.
    expect(within(menu).getByText(/contenu de fan non officiel/i)).toBeInTheDocument();
    expect(screen.getByText('Contenu de fan non officiel')).toBeInTheDocument();

    // Fermer le menu : par son bouton (le focus revient sur « Menu »), ou avec Échap.
    await user.click(within(menu).getByRole('button', { name: 'Fermer le menu' }));
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
    expect(bouton).toHaveFocus();
    expect(screen.getByRole('region', { name: 'Adversaire' })).not.toHaveAttribute('inert');
    // Échap revient d'une vue en arrière, puis ferme.
    await user.click(bouton);
    await user.click(screen.getByRole('button', { name: 'Réglages d’Adversaire' }));
    expect(menuTitle()).toHaveTextContent('Adversaire');
    await user.keyboard('{Escape}');
    expect(menuTitle()).toHaveTextContent('Partie');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
    expect(bouton).toHaveFocus();
    // Le bouton « Menu » le referme aussi.
    await user.click(bouton);
    await user.click(bouton);
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
  });

  it('met en fond ce que donne l’extension de chaque joueur, choisie dans le menu', async () => {
    const user = userEvent.setup();
    portrait();
    renderRoute('/partie', partieServices());
    const moi = screen.getByRole('region', { name: 'Moi' });
    const adversaire = screen.getByRole('region', { name: 'Adversaire' });
    expect(adversaire).not.toHaveAttribute('data-fond');

    // Les réglages de l'adversaire se posent sur la moitié du bas : la sienne reste visible.
    let choix = await openSide(user, 'Réglages d’Adversaire');
    expect(screen.getByRole('region', { name: 'Menu de la partie' })).toHaveClass(
      'partie__menu--bas',
    );
    expect(moi).toHaveAttribute('inert');
    expect(adversaire).not.toHaveAttribute('inert');
    await user.selectOptions(choix, 'stk');
    // Universes Beyond aussi : l'illustration seule, avec l'artiste et les ayants droit.
    await vi.waitFor(() => {
      expect(adversaire).toHaveAttribute('data-fond', 'illustration');
    });
    expect(adversaire.querySelector('.partie__illustration img')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/k1.jpg',
    );
    expect(
      within(adversaire).getByRole('button', { name: /^Voir la carte : Capitaine fictif/ }),
    ).toHaveTextContent(
      'Illustration : Artiste Trois — ™ & © CBS Studios Inc., ™ & © Wizards of the Coast',
    );
    // L'aperçu du menu : la carte entière, en petit.
    const apercu = screen.getByRole('button', { name: 'Choisir l’illustration d’Adversaire' });
    expect(apercu.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/small/k1.jpg',
    );
    expect(screen.getByRole('region', { name: 'Fond d’Adversaire' })).toHaveTextContent(
      'Illustration : Artiste Trois',
    );

    // Une carte sans artiste connu : entière, en vedette, sur la couleur du joueur (aucun dessin
    // de repli).
    await user.selectOptions(choix, 'spm');
    const vedette = await within(adversaire).findByRole('button', {
      name: 'Voir la carte : Héros masqué',
    });
    expect(vedette.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/normal/s1.jpg',
    );
    expect(adversaire).not.toHaveAttribute('data-fond');
    expect(adversaire.querySelector('.partie__illustration')).toBeNull();
    expect(adversaire.querySelector('svg')).toBeNull();

    // L'autre joueur sur la même extension : la même carte vedette, sans fond dessiné.
    choix = await openSide(user, 'Réglages de Moi');
    await user.selectOptions(choix, 'spm');
    await within(moi).findByRole('button', { name: 'Voir la carte : Héros masqué' });
    expect(moi).not.toHaveAttribute('data-fond');
    expect(moi.querySelector('.partie__illustration')).toBeNull();
    expect(moi.querySelector('svg')).toBeNull();

    choix = await openSide(user, 'Réglages d’Adversaire');
    await user.selectOptions(choix, '');
    expect(adversaire).not.toHaveAttribute('data-fond');
    expect(adversaire.querySelector('.partie__illustration')).toBeNull();
    expect(within(adversaire).queryByRole('button', { name: /Voir la carte/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Fond d’Adversaire' })).not.toBeInTheDocument();
  });

  it('choisit d’où vient le fond en pastilles, et quitte depuis la barre du bas', async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    renderRoute('/partie', partieServices());
    // Quitter est dans la barre du bas : le compte reste gardé, rien à confirmer.
    expect(screen.getByRole('link', { name: 'Quitter la partie' })).toHaveAttribute('href', '/');
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    const pastilles = await screen.findByRole('group', { name: 'Fond de la partie de Moi' });
    const pastille = (nom: RegExp) => within(pastilles).getByRole('button', { name: nom });
    await vi.waitFor(() => {
      expect(pastille(/Favorites/)).toBeEnabled();
    });
    expect(pastille(/Favorites/)).toHaveAttribute('aria-pressed', 'true');

    await user.click(pastille(/Toutes/));
    expect(pastille(/Toutes/)).toHaveAttribute('aria-pressed', 'true');
    expect(pastille(/Favorites/)).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('region', { name: 'Fond de Moi' })).toHaveTextContent(
      'Au hasard parmi toutes les cartes',
    );
    // « Choisie » ouvre la galerie des illustrations.
    await user.click(pastille(/Choisie/));
    expect(
      screen.queryByRole('group', { name: 'Fond de la partie de Moi' }),
    ).not.toBeInTheDocument();
  });

  it('met en fond l’illustration d’une carte d’extension classique, avec son artiste', async () => {
    const user = userEvent.setup();
    const hasard = vi.spyOn(Math, 'random').mockReturnValue(0);
    renderRoute('/partie', partieServices());
    const moi = screen.getByRole('region', { name: 'Moi' });
    const fond = () => moi.querySelector('.partie__illustration img')?.getAttribute('src');
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');

    await vi.waitFor(() => {
      expect(moi).toHaveAttribute('data-fond', 'illustration');
    });
    expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');
    const credit = within(moi).getByRole('button', { name: /^Voir la carte : Ourse des bois/ });
    expect(credit).toHaveTextContent(
      'Ourse des bois · Illustration : Artiste Un — ™ & © Wizards of the Coast',
    );
    // En paysage, le menu se range en colonne à côté de la partie : rien n'est recouvert.
    expect(screen.getByRole('region', { name: 'Adversaire' })).not.toHaveAttribute('inert');
    expect(moi).not.toHaveAttribute('inert');
    // Aucune rare ni mythique : le hasard tire parmi toutes les cartes de l'extension.
    const bloc = screen.getByRole('region', { name: 'Fond de Moi' });
    expect(bloc).toHaveTextContent(/au hasard parmi toutes les cartes/i);

    // « Au hasard » tire une autre illustration ; une nouvelle partie aussi.
    hasard.mockReturnValue(0.9);
    await user.click(screen.getByRole('button', { name: 'Illustration au hasard de Moi' }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    expect(bloc).toHaveTextContent('Elfe guetteuse');
    await user.click(screen.getByRole('button', { name: 'Retour au menu de la partie' }));
    expect(screen.getByRole('button', { name: 'Réglages de Moi' })).toHaveTextContent(
      'Fond : Elfe guetteuse',
    );
    hasard.mockReturnValue(0);
    await user.click(screen.getByRole('button', { name: 'Nouvelle partie' }));
    await user.click(screen.getByRole('button', { name: 'Oui, nouvelle partie' }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');

    // Le crédit ouvre la carte en grand.
    await user.click(screen.getByRole('button', { name: 'Fermer le menu' }));
    await user.click(within(moi).getByRole('button', { name: /^Voir la carte : Ourse des bois/ }));
    expect(screen.getByRole('dialog', { name: /Ourse des bois/ })).toBeInTheDocument();
  });

  it('se rabat sur la couleur quand l’illustration ne se charge pas', async () => {
    const user = userEvent.setup();
    renderRoute('/partie', partieServices());
    const moi = screen.getByRole('region', { name: 'Moi' });
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    await vi.waitFor(() => {
      expect(moi).toHaveAttribute('data-fond', 'illustration');
    });
    const image = moi.querySelector('.partie__illustration img');
    if (!image) throw new Error('illustration absente');
    fireEvent.error(image);
    // Ni image cassée, ni crédit orphelin : la couleur du joueur seule.
    expect(moi).not.toHaveAttribute('data-fond');
    expect(within(moi).queryByRole('button', { name: /Voir la carte/ })).toBeNull();
  });

  it('choisit une illustration précise dans la galerie, et des favorites pour le hasard', async () => {
    const user = userEvent.setup();
    const hasard = vi.spyOn(Math, 'random').mockReturnValue(0);
    renderRoute('/partie', partieServices());
    const moi = screen.getByRole('region', { name: 'Moi' });
    const fond = () => moi.querySelector('.partie__illustration img')?.getAttribute('src');
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    await vi.waitFor(() => {
      expect(moi).toHaveAttribute('data-fond', 'illustration');
    });

    // L'aperçu du fond ouvre la galerie de l'extension : les illustrations seules.
    await user.click(screen.getByRole('button', { name: 'Choisir l’illustration de Moi' }));
    expect(menuTitle()).toHaveTextContent('Illustrations');
    expect(menuTitle()).toHaveTextContent('Extension de test · 2 cartes');
    expect(menuTitle()).toHaveFocus();
    const grille = () => screen.getByRole('list', { name: 'Illustrations d’Extension de test' });
    const tuiles = () => within(grille()).getAllByRole('button', { name: /^Mettre en fond : / });
    expect(tuiles()).toHaveLength(2);
    const elfe = 'Mettre en fond : Elfe guetteuse (illustration d’Artiste Deux)';
    expect(
      within(grille()).getByRole('button', { name: elfe }).querySelector('img'),
    ).toHaveAttribute('src', 'https://cards.example.test/art_crop/t2.jpg');
    // Jamais la carte entière (elle a un artiste connu) : son artiste est écrit dessous, et le
    // copyright dans le pied de la galerie, dans la même vue.
    expect(grille().querySelector('img[src*="/small/"]')).toBeNull();
    const tuileElfe = within(grille()).getByRole('button', { name: elfe }).closest('li');
    if (!tuileElfe) throw new Error('tuile absente');
    expect(within(tuileElfe).getByText('Elfe guetteuse')).toBeVisible();
    expect(within(tuileElfe).getByText('Illustration : Artiste Deux')).toBeVisible();
    expect(
      screen.getByText('Illustrations seules, non modifiées · ™ & © Wizards of the Coast'),
    ).toBeVisible();
    expect(
      within(grille()).getByRole('button', {
        name: 'Mettre en fond : Ourse des bois (illustration d’Artiste Un)',
      }),
    ).toHaveAttribute('aria-current', 'true');

    // Choisir une carte la met en fond tout de suite, et elle reste d'une partie à l'autre.
    await user.click(within(grille()).getByRole('button', { name: elfe }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    expect(within(grille()).getByRole('button', { name: elfe })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByText('Fond de Moi : Elfe guetteuse.')).toBeInTheDocument();

    // La recherche : par nom ; Échap la vide d'abord, sans quitter la galerie.
    const recherche = screen.getByRole('searchbox', { name: 'Chercher une carte' });
    await user.type(recherche, 'ourse');
    expect(tuiles()).toHaveLength(1);
    await user.type(recherche, 'x');
    expect(screen.getByText('Aucune carte ne porte ce nom.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(recherche).toHaveValue('');
    expect(tuiles()).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Retour aux réglages de Moi' }));
    expect(screen.getByRole('region', { name: 'Fond de Moi' })).toHaveTextContent(
      'Choisie dans la galerie : elle reste d’une partie à l’autre.',
    );
    await user.click(screen.getByRole('button', { name: 'Retour au menu de la partie' }));
    await user.click(screen.getByRole('button', { name: 'Nouvelle partie' }));
    await user.click(screen.getByRole('button', { name: 'Oui, nouvelle partie' }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');

    // Une favorite : le hasard ne tire plus que parmi elle(s), gardées sur l'appareil.
    await user.click(screen.getByRole('button', { name: 'Réglages de Moi' }));
    await user.click(screen.getByRole('button', { name: 'Choisir l’illustration de Moi' }));
    await user.click(screen.getByRole('button', { name: 'Favorite : Ourse des bois' }));
    expect(screen.getByRole('button', { name: 'Favorite : Ourse des bois' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // L'étoile ne change pas le fond affiché.
    expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    expect(JSON.parse(localStorage.getItem('compagnon-cards.partie.favorites') ?? '{}')).toEqual({
      schemaVersion: 1,
      parExtension: { tst: ['tst/1'] },
    });
    await user.click(screen.getByRole('button', { name: '★ Favorites (1)' }));
    expect(tuiles()).toHaveLength(1);

    // « Au hasard » rend le fond au tirage, parmi les favorites seulement.
    await user.click(screen.getByRole('button', { name: 'Retour aux réglages de Moi' }));
    hasard.mockReturnValue(0.99);
    await user.click(screen.getByRole('button', { name: 'Illustration au hasard de Moi' }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');
    const bloc = screen.getByRole('region', { name: 'Fond de Moi' });
    expect(bloc).toHaveTextContent('Au hasard parmi ta favorite');
    // L'étoile des réglages : la carte affichée quitte les favorites.
    const etoile = within(bloc).getByRole('button', { name: 'Favorite : Ourse des bois' });
    expect(etoile).toHaveAttribute('aria-pressed', 'true');
    await user.click(etoile);
    expect(etoile).toHaveAttribute('aria-pressed', 'false');
    expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');
    expect(bloc).toHaveTextContent(/au hasard parmi toutes les cartes/i);

    // Échap : de la galerie aux réglages, puis à l'accueil du menu.
    await user.click(screen.getByRole('button', { name: 'Choisir l’illustration de Moi' }));
    await user.click(screen.getByRole('button', { name: '★ Favorites (0)' }));
    expect(
      screen.getByText(
        'Aucune favorite pour l’instant : touche l’étoile d’une carte pour ne tirer qu’entre tes favorites.',
      ),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(menuTitle()).toHaveTextContent('Moi');
    await user.keyboard('{Escape}');
    expect(menuTitle()).toHaveTextContent('Partie');
  });

  it('montre aussi les illustrations seules des cartes Universes Beyond, ayant droit compris', async () => {
    const user = userEvent.setup();
    renderRoute('/partie', partieServices());
    await user.selectOptions(await openSide(user, 'Réglages d’Adversaire'), 'stk');
    await user.click(
      await screen.findByRole('button', { name: 'Choisir l’illustration d’Adversaire' }),
    );
    const grille = screen.getByRole('list', { name: 'Illustrations de Star Trek' });
    const tuile = within(grille).getByRole('button', {
      name: 'Mettre en fond : Capitaine fictif (illustration d’Artiste Trois)',
    });
    expect(tuile.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/k1.jpg',
    );
    expect(
      screen.getByText(
        'Illustrations seules, non modifiées · ™ & © CBS Studios Inc., ™ & © Wizards of the Coast',
      ),
    ).toBeVisible();
    // Fermer depuis la galerie ferme tout le menu.
    await user.click(screen.getByRole('button', { name: 'Fermer le menu' }));
    expect(screen.queryByRole('region', { name: 'Menu de la partie' })).not.toBeInTheDocument();
  });

  it('montre entière, dans la galerie, une carte sans artiste connu', async () => {
    const user = userEvent.setup();
    renderRoute('/partie', partieServices());
    await user.selectOptions(await openSide(user, 'Réglages d’Adversaire'), 'spm');
    await user.click(
      await screen.findByRole('button', { name: 'Choisir l’illustration d’Adversaire' }),
    );
    const grille = screen.getByRole('list', { name: 'Illustrations de Marvel’s Spider-Man' });
    const tuile = within(grille).getByRole('button', { name: 'Mettre en fond : Héros masqué' });
    expect(tuile.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/small/s1.jpg',
    );
    expect(tuile.closest('li')).not.toHaveTextContent('Illustration :');
    // Aucune illustration seule à créditer : pas de pied.
    expect(screen.queryByText(/^Illustrations seules/)).toBeNull();
  });

  it('met en fond l’image choisie sur l’appareil pour l’extension, puis la retire', async () => {
    const user = userEvent.setup();
    const revoke = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:fond-spm'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revoke, configurable: true });
    try {
      const services = partieServices();
      const premiere = renderRoute('/partie', services);
      const choix = await openSide(user, 'Réglages de Moi');
      // Sans extension (la couleur seule), pas d'image à choisir.
      expect(screen.queryByLabelText('Choisir une image sur l’appareil')).not.toBeInTheDocument();
      await user.selectOptions(choix, 'spm');
      // La carte vedette, sur la couleur du joueur : pas encore de fond.
      await within(screen.getByRole('region', { name: 'Moi' })).findByRole('button', {
        name: 'Voir la carte : Héros masqué',
      });
      expect(screen.getByRole('region', { name: 'Moi' })).not.toHaveAttribute('data-fond');

      // Importer ouvre le recadrage, sur l'extension du joueur ; « Annuler » ne garde rien.
      const fichier = new File(['pixels'], 'fond.png', { type: 'image/png' });
      await user.upload(screen.getByLabelText('Choisir une image sur l’appareil'), fichier);
      let recadrage = screen.getByRole('dialog', { name: "Recadrer l'image" });
      await user.click(within(recadrage).getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      // Échap a fermé le recadrage seulement : le menu reste ouvert.
      expect(screen.getByRole('region', { name: 'Menu de la partie' })).toBeInTheDocument();
      await expect(services.backgroundImages.load('spm')).resolves.toBeUndefined();

      // L'image est gardée pour l'extension du joueur, sous son code.
      await user.upload(screen.getByLabelText('Choisir une image sur l’appareil'), fichier);
      recadrage = screen.getByRole('dialog', { name: "Recadrer l'image" });
      expect(recadrage).toHaveTextContent('Image gardée pour Marvel’s Spider-Man.');
      expect(within(recadrage).getByRole('slider', { name: 'Zoom' })).toBeDisabled();
      await user.click(within(recadrage).getByRole('button', { name: 'Enregistrer' }));
      expect(
        await screen.findByText('Image gardée pour Marvel’s Spider-Man, sur cet appareil.'),
      ).toBeInTheDocument();
      await expect(services.backgroundImages.load('spm')).resolves.toBeDefined();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      const moi = screen.getByRole('region', { name: 'Moi' });
      expect(moi).toHaveAttribute('data-fond', 'image');
      expect(moi.querySelector('.partie__illustration img')).toHaveAttribute(
        'src',
        'blob:fond-spm',
      );
      // Ton image passe avant les cartes : leur choix attend qu'elle soit retirée.
      const bloc = screen.getByRole('region', { name: 'Fond de Moi' });
      expect(bloc).toHaveTextContent('Ton image passe avant les illustrations des cartes');
      expect(
        within(bloc).getByRole('button', { name: 'Illustration au hasard de Moi' }),
      ).toBeDisabled();
      // Pas de carte vedette ni de crédit par-dessus l'image de la personne.
      expect(within(moi).queryByRole('button', { name: /Voir la carte/ })).toBeNull();

      // Revenir sur l'écran : l'image est relue depuis l'appareil.
      premiere.unmount();
      expect(revoke).toHaveBeenCalledWith('blob:fond-spm');
      renderRoute('/partie', services);
      await vi.waitFor(() => {
        expect(screen.getByRole('region', { name: 'Moi' })).toHaveAttribute('data-fond', 'image');
      });
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      expect(screen.getByRole('button', { name: 'Réglages de Moi' })).toHaveTextContent(
        'Fond : Ton image',
      );

      // « Retirer mon image » rend le fond aux cartes : la carte vedette, sur la couleur.
      await user.click(screen.getByRole('button', { name: 'Réglages de Moi' }));
      await user.click(screen.getByRole('button', { name: 'Retirer mon image' }));
      await vi.waitFor(() => {
        expect(screen.getByRole('region', { name: 'Moi' })).not.toHaveAttribute('data-fond');
      });
      await expect(services.backgroundImages.load('spm')).resolves.toBeUndefined();
    } finally {
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('donne au joueur du bas l’extension du deck lancé, sans changer une carte choisie', async () => {
    const user = userEvent.setup();
    const services = partieServices();
    const fond = () =>
      screen
        .getByRole('region', { name: 'Moi' })
        .querySelector('.partie__illustration img')
        ?.getAttribute('src');
    const premiere = renderRoute('/partie', services);
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    await user.click(await screen.findByRole('button', { name: 'Choisir l’illustration de Moi' }));
    await user.click(
      screen.getByRole('button', {
        name: 'Mettre en fond : Elfe guetteuse (illustration d’Artiste Deux)',
      }),
    );
    premiere.unmount();

    // Un deck de la même extension : la carte choisie reste.
    const deuxieme = renderRoute('/partie?extension=tst', services);
    await vi.waitFor(() => {
      expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    });
    deuxieme.unmount();

    // Un deck d'une autre extension : le joueur du bas la prend, avec une carte à elle.
    renderRoute('/partie?extension=stk', services);
    await vi.waitFor(() => {
      expect(fond()).toBe('https://cards.example.test/art_crop/k1.jpg');
    });
    expect(screen.getByRole('region', { name: 'Adversaire' })).not.toHaveAttribute('data-fond');
  });

  it('relit les favorites gardées, et oublie la carte choisie en changeant d’extension', async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.setItem(
      'compagnon-cards.partie.favorites',
      JSON.stringify({ schemaVersion: 1, parExtension: { tst: ['tst/2'] } }),
    );
    reloadFavorites();
    renderRoute('/partie', partieServices());
    const moi = screen.getByRole('region', { name: 'Moi' });
    const fond = () => moi.querySelector('.partie__illustration img')?.getAttribute('src');
    const choix = await openSide(user, 'Réglages de Moi');
    await user.selectOptions(choix, 'tst');
    // La seule favorite de l'extension : le hasard ne tire qu'elle.
    await vi.waitFor(() => {
      expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    });
    const bloc = screen.getByRole('region', { name: 'Fond de Moi' });
    expect(bloc).toHaveTextContent('Au hasard parmi ta favorite');

    // Une carte choisie dans la galerie ne suit pas le joueur dans une autre extension.
    await user.click(screen.getByRole('button', { name: 'Choisir l’illustration de Moi' }));
    await user.click(
      screen.getByRole('button', {
        name: 'Mettre en fond : Ourse des bois (illustration d’Artiste Un)',
      }),
    );
    expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');
    // Revenir aux réglages redessine la vue : on reprend sa liste d'extensions.
    await user.click(screen.getByRole('button', { name: 'Retour aux réglages de Moi' }));
    const extension = () => screen.getByRole('combobox', { name: 'Extension de son deck' });
    await user.selectOptions(extension(), 'stk');
    await vi.waitFor(() => {
      expect(fond()).toBe('https://cards.example.test/art_crop/k1.jpg');
    });
    await user.selectOptions(extension(), 'tst');
    await vi.waitFor(() => {
      expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    });
    expect(screen.getByRole('region', { name: 'Fond de Moi' })).toHaveTextContent(
      'Au hasard parmi ta favorite',
    );
  });

  it('dit quand les cartes ne se chargent pas, et réessaie', async () => {
    const user = userEvent.setup();
    let echecs = 1;
    const services = makeServices({
      setsStore: createSetsStore(() =>
        Promise.resolve({ sets: SETS, fetchedAt: new Date(), source: 'cache' }),
      ),
      cardsStore: createCardsStore((code) => {
        echecs -= 1;
        return echecs >= 0
          ? Promise.reject(new Error('réseau coupé'))
          : Promise.resolve({ cards: CARDS[code] ?? [], fetchedAt: new Date(), source: 'cache' });
      }),
    });
    renderRoute('/partie', services);
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    const bloc = screen.getByRole('region', { name: 'Fond de Moi' });
    await vi.waitFor(() => {
      expect(bloc).toHaveTextContent(CARDS_ERROR_MESSAGE);
    });
    expect(
      within(bloc).getByRole('button', { name: 'Illustration au hasard de Moi' }),
    ).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Retour au menu de la partie' }));
    expect(screen.getByRole('button', { name: 'Réglages de Moi' })).toHaveTextContent(
      'Fond : Cartes indisponibles',
    );

    await user.click(screen.getByRole('button', { name: 'Réglages de Moi' }));
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    await vi.waitFor(() => {
      expect(screen.getByRole('region', { name: 'Moi' })).toHaveAttribute(
        'data-fond',
        'illustration',
      );
    });
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
  });

  it('nomme une extension qui n’est plus proposée (« The List »), sans « Réessayer »', async () => {
    // Une partie enregistrée avant que l'appli cesse de proposer « The List » : le côté la garde.
    const user = userEvent.setup();
    localStorage.setItem(
      'compagnon-cards.partie',
      JSON.stringify({
        game: { players: Array.from({ length: 2 }, () => ({ life: 20, poison: 0 })), history: [] },
        sides: [{ name: 'Moi', color: 'R', set: 'plst', seed: 0.3, source: 'favorites' }],
        showPoison: false,
        wins: [0, 0],
      }),
    );
    const services = makeServices({
      setsStore: createSetsStore(() =>
        Promise.resolve({ sets: SETS, fetchedAt: new Date(), source: 'cache' }),
      ),
      // Comme le cas d'usage : rien n'est chargé pour elle.
      cardsStore: createCardsStore((code) => Promise.reject(new UnavailableSetError(code))),
    });
    renderRoute('/partie', services);

    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    const ligne = await screen.findByRole('button', { name: 'Réglages de Moi' });
    await vi.waitFor(() => {
      expect(ligne).toHaveTextContent('Fond : Extension non proposée');
    });
    expect(ligne).toHaveTextContent('The List');
    expect(ligne).not.toHaveTextContent('PLST');

    const choix = await openSide(user, 'Réglages de Moi');
    expect(within(choix).getByRole('option', { name: 'The List (non proposée)' })).toBeVisible();
    const bloc = screen.getByRole('region', { name: 'Fond de Moi' });
    expect(bloc).toHaveTextContent(
      '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici. Choisis une autre extension, ou la couleur seule.',
    );
    // Réessayer ne changerait rien : le bouton n'est pas proposé.
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Menu de la partie' })).not.toHaveTextContent('PLST');

    // On en sort en choisissant une autre extension.
    await user.selectOptions(choix, 'tst');
    expect(screen.queryByRole('option', { name: /The List/ })).not.toBeInTheDocument();
  });

  it('garde le focus dans la galerie : à l’ouverture, et en retirant des favorites', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'compagnon-cards.partie.favorites',
      JSON.stringify({ schemaVersion: 1, parExtension: { tst: ['tst/1', 'tst/2'] } }),
    );
    reloadFavorites();
    renderRoute('/partie', partieServices());
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    const apercu = screen.getByRole('button', { name: 'Choisir l’illustration de Moi' });
    await vi.waitFor(() => {
      expect(apercu).toBeEnabled();
    });
    // À l'ouverture, le focus est sur le titre : Échap revient aussitôt aux réglages.
    await user.click(apercu);
    expect(menuTitle()).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(menuTitle()).toHaveTextContent('Moi');

    // Dans la vue « Favorites », une étoile retirée emporte sa tuile : le focus passe à la
    // voisine, puis au filtre quand il n'en reste plus.
    await user.click(screen.getByRole('button', { name: 'Choisir l’illustration de Moi' }));
    await user.click(screen.getByRole('button', { name: '★ Favorites (2)' }));
    await user.click(screen.getByRole('button', { name: 'Favorite : Ourse des bois' }));
    expect(screen.getByRole('button', { name: 'Favorite : Elfe guetteuse' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Favorite : Elfe guetteuse' }));
    expect(screen.getByRole('button', { name: '★ Favorites (0)' })).toHaveFocus();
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
  it('ne lit l’image que sous le code de l’extension, et en offre une à toute extension', async () => {
    const user = userEvent.setup();
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:ancienne'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    try {
      const services = partieServices();
      // Une image restée sous une ancienne clé d'ambiance (« toile ») : la migration de la base
      // la range sous « spm » ; l'écran, lui, ne lit plus que le code de l'extension.
      await services.backgroundImages.save('toile', new Blob(['x'], { type: 'image/png' }));
      renderRoute('/partie', services);
      await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'spm');
      const moi = screen.getByRole('region', { name: 'Moi' });
      await within(moi).findByRole('button', { name: 'Voir la carte : Héros masqué' });
      expect(moi).not.toHaveAttribute('data-fond');
      expect(screen.queryByRole('button', { name: 'Retirer mon image' })).not.toBeInTheDocument();

      // Toute extension peut avoir son image.
      await user.selectOptions(
        screen.getByRole('combobox', { name: 'Extension de son deck' }),
        'tst',
      );
      expect(screen.getByLabelText('Choisir une image sur l’appareil')).toBeInTheDocument();
      expect(screen.getByText(/Fond des parties : Extension de test\./u)).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('donne deux cartes différentes à deux joueurs de la même extension, sans que l’un change l’autre', async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    // Trois cartes : avec deux seulement, « Au hasard » n'aurait que la carte de l'autre à donner.
    const troisieme = makeCard({
      id: 't3',
      collectorNumber: '3',
      name: 'Loup des plaines',
      artist: 'Artiste Quatre',
      images: imagesOf('t3'),
    });
    renderRoute('/partie', partieServices({ ...CARDS, tst: [...(CARDS.tst ?? []), troisieme] }));
    const fondDe = (nom: string) =>
      screen
        .getByRole('region', { name: nom })
        .querySelector('.partie__illustration img')
        ?.getAttribute('src');
    await user.selectOptions(await openSide(user, 'Réglages de Moi'), 'tst');
    await user.selectOptions(await openSide(user, 'Réglages d’Adversaire'), 'tst');
    await vi.waitFor(() => {
      expect(fondDe('Adversaire')).toBeTruthy();
    });
    const adversaire = fondDe('Adversaire');
    expect(fondDe('Moi')).not.toBe(adversaire);

    // « Au hasard » pour Moi : le fond de l'adversaire ne bouge pas.
    await openSide(user, 'Réglages de Moi');
    await user.click(screen.getByRole('button', { name: 'Illustration au hasard de Moi' }));
    expect(fondDe('Adversaire')).toBe(adversaire);
    expect(fondDe('Moi')).not.toBe(adversaire);
  });

  it('retire au hasard une carte choisie qui n’est plus dans l’extension, et à chaque manche', async () => {
    const user = userEvent.setup();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const cote = { name: 'Moi', color: 'R', set: 'tst', seed: 0 };
    localStorage.setItem(
      'compagnon-cards.partie',
      JSON.stringify({
        game: {
          players: [
            { life: 20, poison: 0 },
            { life: 20, poison: 0 },
          ],
          history: [],
        },
        // La carte choisie, « tst/99 », n'existe plus : la graine décide (Ourse des bois).
        sides: [{ ...cote, card: 'tst/99', chosen: true }],
      }),
    );
    renderRoute('/partie', partieServices());
    const moi = screen.getByRole('region', { name: 'Moi' });
    const fond = () => moi.querySelector('.partie__illustration img')?.getAttribute('src');
    await vi.waitFor(() => {
      expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');
    });
    await openSide(user, 'Réglages de Moi');
    expect(screen.getByRole('region', { name: 'Fond de Moi' })).toHaveTextContent(
      /au hasard parmi toutes les cartes/i,
    );

    // « Nouvelle partie » retire bien une carte, au lieu de rester sur la carte disparue.
    await user.click(screen.getByRole('button', { name: 'Retour au menu de la partie' }));
    await user.click(screen.getByRole('button', { name: 'Nouvelle partie' }));
    await user.click(screen.getByRole('button', { name: 'Oui, nouvelle partie' }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t2.jpg');
    await user.click(screen.getByRole('button', { name: 'Fermer le menu' }));

    // La manche suivante aussi tire une autre carte.
    random.mockReturnValue(0);
    for (let i = 0; i < 20; i++) {
      fireEvent.click(within(moi).getByRole('button', { name: 'Retirer un point de vie : Moi' }));
    }
    fireEvent.click(within(moi).getByRole('button', { name: 'Manche suivante' }));
    expect(fond()).toBe('https://cards.example.test/art_crop/t1.jpg');
  });

  it('suit la rotation de l’écran, menu ouvert : colonne, puis moitié couverte', async () => {
    const user = userEvent.setup();
    let paysage = true;
    const ecouteurs = new Set<() => void>();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          get matches() {
            return paysage;
          },
          media: query,
          addEventListener: (_: string, ecouteur: () => void) => ecouteurs.add(ecouteur),
          removeEventListener: (_: string, ecouteur: () => void) => ecouteurs.delete(ecouteur),
        }) as unknown as MediaQueryList,
    );
    renderRoute('/partie');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const tirages = () => screen.getByRole('group', { name: 'Tirages' }).parentElement;
    expect(screen.getByRole('region', { name: 'Adversaire' })).not.toHaveAttribute('inert');
    expect(tirages()).not.toHaveAttribute('inert');

    // Portrait : le menu couvre la moitié du haut, inerte comme la ligne de partage.
    paysage = false;
    act(() => {
      ecouteurs.forEach((ecouteur) => {
        ecouteur();
      });
    });
    expect(screen.getByRole('region', { name: 'Adversaire' })).toHaveAttribute('inert');
    expect(tirages()).toHaveAttribute('inert');

    paysage = true;
    act(() => {
      ecouteurs.forEach((ecouteur) => {
        ecouteur();
      });
    });
    expect(screen.getByRole('region', { name: 'Adversaire' })).not.toHaveAttribute('inert');
    expect(ecouteurs.size).toBe(1);
  });
});
