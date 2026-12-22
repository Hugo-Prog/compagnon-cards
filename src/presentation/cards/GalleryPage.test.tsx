import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadSetCards, LoadSetCardsResult } from '../../application/cards/load-set-cards';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { simulerEcran } from '../../test/screen-width';
import { createSetsStore } from '../sets/sets-store';
import { createCardsStore } from './cards-store';
import { reloadFavorites } from '../backdrop/backdrop-favorites';
import { reloadCardZoom, setCardZoom, setGalleryWidth } from './card-zoom';
import type { Card } from '../../domain/cards/card';
import { defaultBannerPrefs, storeBannerPrefs } from '../banner/banner-prefs';
import type { UserEvent } from '@testing-library/user-event';

const cartes = [
  makeCard({
    id: 'c1',
    collectorNumber: '1',
    lang: 'fr',
    name: 'Test Bear',
    printedName: 'Ours de test',
  }),
  makeCard({
    id: 'c2',
    collectorNumber: '2',
    name: 'Bolt',
    colors: ['R'],
    rarity: 'rare',
    typeLine: 'Instant',
  }),
  makeCard({ id: 'c3', collectorNumber: '3', name: 'Faceless', images: undefined }),
];

function result(overrides: Partial<LoadSetCardsResult> = {}): LoadSetCardsResult {
  return { cards: cartes, fetchedAt: new Date(2026, 11, 10), source: 'network', ...overrides };
}

function renderGallery(
  loadSetCards: LoadSetCards,
  set: { code: string; name: string } = { code: 'tst', name: 'Terres de Test' },
) {
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet(set)],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  return renderRoute(
    `/extensions/${set.code.toUpperCase()}`,
    makeServices({ cardsStore: createCardsStore(loadSetCards), setsStore }),
  );
}

/** Images fictives d'une carte, reconnaissables à son identifiant. */
const imagesOf = (id: string) => ({
  small: `https://cards.example.test/small/${id}.jpg`,
  normal: `https://cards.example.test/normal/${id}.jpg`,
  artCrop: `https://cards.example.test/art_crop/${id}.jpg`,
});

/** Des cartes aux images distinctes ; la dernière sans artiste connu. */
const illustrees: Card[] = [
  makeCard({ id: 'i1', collectorNumber: '1', name: 'Ourse', artist: 'Peintre Un' }),
  makeCard({ id: 'i2', collectorNumber: '2', name: 'Éclair', artist: 'Peintre Deux' }),
  makeCard({ id: 'i3', collectorNumber: '3', name: 'Masque', artist: undefined }),
].map((c) => ({ ...c, images: imagesOf(c.id) }));

/** Ouvre la galerie pour étoiler ses favorites, depuis le menu du bandeau réglé sur Favorites. */
async function ouvrirFavorites(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Favorites' }));
  await user.click(screen.getByRole('button', { name: 'Étoiler des cartes dans la galerie' }));
}

const nomsVisibles = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((li) => li.textContent || li.querySelector('img')?.getAttribute('alt'));

describe('GalleryPage', () => {
  it('charge les cartes de l’extension et affiche son nom', async () => {
    const load = vi.fn<LoadSetCards>(() => Promise.resolve(result()));
    renderGallery(load);

    expect(screen.getByRole('status')).toHaveTextContent('Chargement des cartes');
    expect(await screen.findByText('3 cartes sur 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Terres de Test' })).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith('tst');
  });

  it('affiche les images, un badge pour les cartes en anglais, et mène aux fiches', async () => {
    renderGallery(() => Promise.resolve(result()));
    const ours = await screen.findByRole('img', { name: 'Ours de test' });
    // jsdom fait 1024 px de large : un ordinateur, dont le cran de départ charge l'image normale.
    expect(ours).toHaveAttribute('src', cartes[0]?.images?.normal);
    expect(ours.closest('a')).toHaveAttribute('href', '/extensions/tst/cartes/1');
    expect(ours.closest('a')).not.toHaveTextContent('EN');
    expect(screen.getByRole('img', { name: 'Bolt' }).closest('a')).toHaveTextContent('EN');
    expect(screen.getByText('Faceless')).toBeInTheDocument();
    // Hors du choix d'un fond, la galerie montre les cartes entières, sans pied d'illustrations.
    expect(screen.getByRole('list').querySelector('img[src*="art_crop"]')).toBeNull();
    expect(screen.queryByText(/^Illustrations seules/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Cartes plus grandes' })).toBeVisible();
  });

  it('combine les filtres, puis les efface', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    // La loupe du bandeau déplie la recherche ; l'entonnoir, ses filtres.
    await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Filtres' }));

    await user.click(screen.getByRole('checkbox', { name: 'Rouge' }));
    expect(screen.getByText('1 carte sur 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtres (1 actif)' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('checkbox', { name: 'Créature' }));
    expect(screen.getByText('Aucune carte ne correspond à ces filtres.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(screen.getByText('3 cartes sur 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).not.toBeInTheDocument();
  });

  it('cherche par nom français ou anglais, et filtre par rareté et coût', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
    await user.click(screen.getByRole('button', { name: 'Filtres' }));

    await user.type(screen.getByLabelText('Rechercher une carte'), 'ours');
    expect(screen.getByText('1 carte sur 3')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Rechercher une carte'));

    await user.click(screen.getByRole('checkbox', { name: 'Rare' }));
    await user.click(screen.getByRole('checkbox', { name: 'Coût 2' }));
    expect(nomsVisibles()).toEqual(['EN']);
    await user.click(screen.getByRole('checkbox', { name: 'Coût 2' }));
    expect(screen.getByText('1 carte sur 3')).toBeInTheDocument();
  });

  it('prévient quand les cartes viennent d’un cache périmé', async () => {
    renderGallery(() => Promise.resolve(result({ source: 'stale-cache' })));
    expect(await screen.findByText(/cartes en cache du 10\/12\/2026/)).toBeInTheDocument();
  });

  it('affiche une erreur et permet de réessayer', async () => {
    const user = userEvent.setup();
    const load = vi
      .fn<LoadSetCards>()
      .mockRejectedValueOnce(new Error('hors ligne'))
      .mockResolvedValueOnce(result());
    renderGallery(load);

    const alerte = await screen.findByRole('alert');
    await user.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('3 cartes sur 3')).toBeInTheDocument();
  });

  it('étoile les favorites du bandeau et de la Partie dans la galerie', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');

    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    // Le bandeau part des marquantes : on passe aux favorites, dans le menu.
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Favorites' }));
    // L'étoile, à côté de l'aperçu des favorites, mène à la galerie.
    await user.click(screen.getByRole('button', { name: 'Étoiler des cartes dans la galerie' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/0 favorite\b/)).toBeVisible();

    // Un toucher choisit la carte au lieu d'ouvrir sa fiche ; un second la retire.
    const bolt = screen.getByRole('button', { name: 'Favorite : Bolt' });
    await user.click(bolt);
    expect(bolt).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Favorite : Faceless' }));
    expect(screen.getByText(/2 favorites/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Favorite : Faceless' }));
    expect(screen.getByText(/1 favorite\b/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(screen.queryByRole('button', { name: /^Favorite :/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Bolt/ })).toBeVisible();
    expect(localStorage.getItem('compagnon-cards.partie.favorites')).toContain('tst/2');
  });

  it('garde le bandeau et change seulement le contenu d’un onglet à l’autre', async () => {
    const user = userEvent.setup();
    const { router } = renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    const onglets = within(screen.getByRole('navigation', { name: 'Sections de l’extension' }));
    expect(onglets.getByRole('link', { name: 'Galerie' })).toHaveAttribute('aria-current', 'page');

    await user.click(onglets.getByRole('link', { name: 'Decks' }));
    expect(router.state.location.pathname).toBe('/extensions/tst/decks');
    expect(await screen.findByRole('heading', { name: 'Mes decks gardés' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Terres de Test' })).toBeVisible();
    expect(onglets.getByRole('link', { name: 'Decks' })).toHaveAttribute('aria-current', 'page');
    // La loupe ne sert qu'à la galerie.
    expect(screen.queryByRole('button', { name: 'Recherche et filtres' })).not.toBeInTheDocument();

    await user.click(onglets.getByRole('link', { name: 'Mes cartes' }));
    expect(
      await screen.findByRole('heading', { name: 'Mes cartes de Terres de Test' }),
    ).toBeVisible();
    expect(onglets.getByRole('link', { name: 'Mes cartes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  describe('taille des cartes', () => {
    const ours = () => screen.getByRole('img', { name: 'Ours de test' });
    const grille = () => screen.getByRole('list');
    const plusGrandes = () => screen.getByRole('button', { name: 'Cartes plus grandes' });

    beforeEach(() => {
      localStorage.clear();
      reloadCardZoom();
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      localStorage.clear();
      reloadCardZoom();
    });

    it('grossit les cartes au zoom sur téléphone, avec l’image normale pour rester nette', async () => {
      simulerEcran(false);
      reloadCardZoom();
      const user = userEvent.setup();
      renderGallery(() => Promise.resolve(result()));
      await screen.findByText('3 cartes sur 3');
      expect(grille()).toHaveAttribute('data-zoom', '1');
      expect(ours().getAttribute('src')).toMatch(/small/);
      await user.click(plusGrandes());
      expect(grille()).toHaveAttribute('data-zoom', '2');
      expect(ours().getAttribute('src')).toMatch(/normal/);
      // Le téléphone s'arrête au cran 4 : une carte par rangée.
      await user.click(plusGrandes());
      await user.click(plusGrandes());
      expect(grille()).toHaveAttribute('data-zoom', '4');
      expect(plusGrandes()).toBeDisabled();
    });

    it('part du cran 4 sur ordinateur, et charge la grande image aux crans 5 et 6', async () => {
      // jsdom fait 1024 px de large : un ordinateur, de densité 1.
      const user = userEvent.setup();
      renderGallery(() => Promise.resolve(result()));
      await screen.findByText('3 cartes sur 3');
      expect(grille()).toHaveAttribute('data-zoom', '4');
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.normal);
      // Rien n'est gardé tant que rien n'est choisi.
      expect(localStorage.getItem('compagnon-cards.taille-cartes')).toBeNull();

      await user.click(plusGrandes());
      expect(grille()).toHaveAttribute('data-zoom', '5');
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.large);
      await user.click(plusGrandes());
      expect(grille()).toHaveAttribute('data-zoom', '6');
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.large);
      expect(plusGrandes()).toBeDisabled();
      // L'image n'est jamais retouchée : ni recadrage, ni filtre, ni autre adresse que Scryfall.
      expect(ours()).not.toHaveAttribute('style');
      expect(ours()).not.toHaveAttribute('srcset');
    });

    it('mesure sa largeur : à 1440 px, « + » s’arrête au cran 5, le cran 6 n’y changerait rien', async () => {
      // La place de la galerie sur un écran de 1440 px : 2 cartes par rangée aux crans 5 et 6.
      const mesure = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          return { width: this.classList.contains('gallery') ? 1104 : 0 } as DOMRect;
        });
      const user = userEvent.setup();
      const { unmount } = renderGallery(() => Promise.resolve(result()));
      await screen.findByText('3 cartes sur 3');
      expect(grille()).toHaveAttribute('data-zoom', '4');
      expect(screen.getByRole('slider', { name: 'Taille des cartes' })).toHaveAttribute('max', '5');
      await user.click(plusGrandes());
      expect(grille()).toHaveAttribute('data-zoom', '5');
      expect(plusGrandes()).toBeDisabled();
      expect(localStorage.getItem('compagnon-cards.taille-cartes')).toBe('5');
      // La galerie quittée, sa largeur ne compte plus.
      unmount();
      mesure.mockRestore();
      act(() => {
        setGalleryWidth(null);
      });
    });

    it('retombe sur l’image normale si la grande ne vient pas (hors ligne)', async () => {
      localStorage.setItem('compagnon-cards.taille-cartes', '6');
      reloadCardZoom();
      renderGallery(() => Promise.resolve(result()));
      await screen.findByText('3 cartes sur 3');
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.large);
      // La grande image n'est pas gardée hors ligne : le navigateur échoue à la charger.
      fireEvent.error(ours());
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.normal);
      // La normale manque aussi : il reste la petite.
      fireEvent.error(ours());
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.small);
      // Plus rien à essayer : on n'insiste pas (pas de boucle de chargement).
      fireEvent.error(ours());
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.small);
      fireEvent.error(ours());
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.small);
      // Les autres cartes gardent leur grande image.
      expect(screen.getByRole('img', { name: 'Bolt' })).toHaveAttribute(
        'src',
        cartes[1]?.images?.large,
      );
    });

    it('retombe sur la grande image si la normale ne vient pas (galerie parcourue en grand)', async () => {
      // Hors ligne, la galerie demande d'abord la normale ; seule la grande est en cache.
      localStorage.setItem('compagnon-cards.taille-cartes', '5');
      reloadCardZoom();
      const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      renderGallery(() => Promise.resolve(result()));
      await screen.findByText('3 cartes sur 3');
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.normal);
      fireEvent.error(ours());
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.large);
      // Une adresse qui a échoué n'est pas redemandée quand le cran change.
      act(() => {
        setCardZoom(3);
      });
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.large);
      expect(screen.getByRole('img', { name: 'Bolt' })).toHaveAttribute(
        'src',
        cartes[1]?.images?.normal,
      );
      // Au petit cran, la petite image, toujours disponible, reprend sa place.
      act(() => {
        setCardZoom(1);
      });
      expect(ours()).toHaveAttribute('src', cartes[0]?.images?.small);
      reseau.mockRestore();
    });

    it('charge la normale au plus grand cran pour une carte sans grande image connue', async () => {
      localStorage.setItem('compagnon-cards.taille-cartes', '6');
      reloadCardZoom();
      renderGallery(() => Promise.resolve(result({ cards: illustrees })));
      await screen.findByText('3 cartes sur 3');
      expect(screen.getByRole('img', { name: 'Ourse' })).toHaveAttribute(
        'src',
        'https://cards.example.test/normal/i1.jpg',
      );
    });
  });

  it('ouvre la galerie pour étoiler ses favorites, depuis un autre onglet', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    const { router } = renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    await act(() => router.navigate('/extensions/tst/decks'));
    await screen.findByRole('heading', { name: 'Mes decks gardés' });
    await ouvrirFavorites(user);
    expect(router.state.location.pathname).toBe('/extensions/tst');
    expect(await screen.findByRole('button', { name: 'Favorite : Bolt' })).toBeVisible();
  });

  it('choisit dans la galerie la carte fixe du bandeau', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    await user.click(screen.getByRole('button', { name: 'Choisie' }));
    // Pas de hasard pour une carte choisie : pas de dé, un bouton vers la galerie.
    expect(screen.queryByRole('button', { name: 'Une autre au hasard' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Choisir une carte dans la galerie' })).toBeVisible();
    // La vignette de l'aperçu est aussi un bouton qui ouvre la galerie.
    await user.click(
      screen.getByRole('button', { name: /^Choisir une carte dans la galerie \(aperçu/ }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mettre dans le bandeau : Bolt' }));

    // Retour à la galerie ; le bandeau montre la carte, et le menu la nomme.
    expect(
      screen.queryByRole('button', { name: /^Mettre dans le bandeau/ }),
    ).not.toBeInTheDocument();
    const bandeau = screen.getByRole('heading', { name: 'Terres de Test' }).closest('header');
    expect(bandeau).toHaveTextContent('Bolt');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    expect(menu).toHaveTextContent('Ta carte choisie, toujours la même.');
    expect(menu.querySelector('.bandeau-menu__apercu strong')).toHaveTextContent('Bolt');
    expect(
      within(menu).getByRole('button', {
        name: 'Choisir une autre carte dans la galerie (aperçu : Bolt)',
      }),
    ).toBeVisible();
    expect(
      within(menu).getByRole('button', {
        name: 'Choisir une autre carte dans la galerie',
      }),
    ).toHaveAttribute('title', 'Choisir une autre carte dans la galerie');
    expect(within(menu).getByRole('button', { name: 'Défilement' })).toBeDisabled();
    // Le bouton à côté de l'aperçu rouvre la galerie, comme la vignette.
    await user.click(
      within(menu).getByRole('button', {
        name: 'Choisir une autre carte dans la galerie',
      }),
    );
    expect(
      await screen.findByRole('button', { name: 'Mettre dans le bandeau : Bolt' }),
    ).toBeVisible();
  });

  it('montre les illustrations seules pour étoiler ses favorites, artiste et copyright compris', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result({ cards: illustrees })));
    await screen.findByText('3 cartes sur 3');
    await ouvrirFavorites(user);

    const grille = screen.getByRole('list', { name: 'Illustrations de Terres de Test' });
    const eclair = within(grille).getByRole('button', { name: 'Favorite : Éclair' });
    // L'illustration seule (art_crop), jamais la carte entière.
    expect(eclair.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/i2.jpg',
    );
    const tuile = eclair.closest('li');
    if (!tuile) throw new Error('tuile absente');
    // Sous l'illustration : le nom de la carte et son artiste.
    expect(within(tuile).getByText('Éclair')).toBeVisible();
    expect(within(tuile).getByText('Illustration : Peintre Deux')).toBeVisible();
    // Le copyright, dans le pied de la grille.
    expect(
      screen.getByText('Illustrations seules, non modifiées · ™ & © Wizards of the Coast'),
    ).toBeVisible();
    // Le zoom des cartes entières n'a pas de sens ici.
    expect(screen.queryByRole('button', { name: 'Cartes plus grandes' })).toBeNull();

    // L'étoile ronde, dans le coin : pressée, la carte est favorite.
    expect(eclair).toHaveAttribute('aria-pressed', 'false');
    expect(eclair).toHaveTextContent('☆');
    await user.click(eclair);
    expect(eclair).toHaveAttribute('aria-pressed', 'true');
    expect(eclair).toHaveTextContent('★');
    expect(screen.getByText(/1 favorite\b/)).toBeVisible();

    // Les filtres restent là : la recherche réduit la grille.
    await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
    await user.type(screen.getByLabelText('Rechercher une carte'), 'ours');
    expect(within(grille).getAllByRole('button')).toHaveLength(1);
  });

  it('montre entière une carte sans artiste connu, sans illustration seule', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result({ cards: illustrees })));
    await screen.findByText('3 cartes sur 3');
    await ouvrirFavorites(user);
    const masque = screen.getByRole('button', { name: 'Favorite : Masque' });
    expect(masque.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/small/i3.jpg',
    );
    expect(masque.querySelector('.illustrations__cadre--entiere')).not.toBeNull();
    // Pas de ligne d'artiste inventée : la carte entière le nomme elle-même.
    expect(masque.closest('li')).not.toHaveTextContent('Illustration :');
  });

  it('garde le nom d’une carte sans aucune image à la place de son illustration', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    await ouvrirFavorites(user);
    const faceless = screen.getByRole('button', { name: 'Favorite : Faceless' });
    expect(faceless.querySelector('img')).toBeNull();
    expect(faceless.querySelector('.illustrations__vide')).toHaveTextContent('Faceless');
  });

  it('nomme l’ayant droit d’une licence dans le pied des illustrations', async () => {
    localStorage.clear();
    reloadFavorites();
    const user = userEvent.setup();
    renderGallery(
      () => Promise.resolve(result({ cards: illustrees.map((c) => ({ ...c, set: 'spm' })) })),
      { code: 'spm', name: 'Marvel’s Spider-Man' },
    );
    await screen.findByText('3 cartes sur 3');
    await ouvrirFavorites(user);
    expect(
      screen.getByText(
        'Illustrations seules, non modifiées · © MARVEL, ™ & © Wizards of the Coast',
      ),
    ).toBeVisible();
  });

  it('entoure d’un liseré l’illustration déjà choisie pour le bandeau', async () => {
    localStorage.clear();
    reloadFavorites();
    storeBannerPrefs({ tst: { ...defaultBannerPrefs(0), source: 'chosen', card: 'tst/2' } });
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result({ cards: illustrees })));
    await screen.findByText('3 cartes sur 3');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    await user.click(
      screen.getByRole('button', { name: 'Choisir une autre carte dans la galerie' }),
    );
    const grille = screen.getByRole('list', { name: 'Illustrations de Terres de Test' });
    const eclair = within(grille).getByRole('button', { name: 'Mettre dans le bandeau : Éclair' });
    expect(eclair).toHaveAttribute('aria-current', 'true');
    expect(eclair.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/i2.jpg',
    );
    // Pas d'étoile en choisissant une carte : toucher l'illustration la choisit.
    expect(eclair).not.toHaveAttribute('aria-pressed');
    expect(grille.querySelector('.illustrations__etoile')).toBeNull();
    const ourse = within(grille).getByRole('button', { name: 'Mettre dans le bandeau : Ourse' });
    expect(ourse).not.toHaveAttribute('aria-current');
    expect(
      within(ourse.closest('li') ?? grille).getByText('Illustration : Peintre Un'),
    ).toBeVisible();
    expect(screen.getByText(/^Illustrations seules, non modifiées · /)).toBeVisible();

    // Choisir une autre carte : retour à la galerie des cartes entières, le bandeau la montre.
    await user.click(ourse);
    expect(screen.queryByRole('list', { name: 'Illustrations de Terres de Test' })).toBeNull();
    expect(screen.queryByText(/^Illustrations seules/)).toBeNull();
    const bandeau = screen.getByRole('heading', { name: 'Terres de Test' }).closest('header');
    expect(bandeau).toHaveTextContent('Ourse');
    // En rouvrant le choix, le liseré a suivi la nouvelle carte.
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    await user.click(
      screen.getByRole('button', { name: 'Choisir une autre carte dans la galerie' }),
    );
    expect(screen.getByRole('button', { name: 'Mettre dans le bandeau : Ourse' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(
      screen.getByRole('button', { name: 'Mettre dans le bandeau : Éclair' }),
    ).not.toHaveAttribute('aria-current');
  });
});
