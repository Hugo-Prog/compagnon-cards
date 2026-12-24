import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadSetCards, LoadSetCardsResult } from '../../application/cards/load-set-cards';
import { createPoolUseCases, type PoolUseCases } from '../../application/collection/pools';
import { makeCard, makeSet } from '../../test/fixtures';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, renderRoute } from '../../test/render-app';
import { simulerEcran } from '../../test/screen-width';
import { createCollectionStore } from '../collection/collection-store';
import { createSetsStore } from '../sets/sets-store';
import { createCardsStore } from './cards-store';
import { reloadFavorites, storeFavorites } from '../backdrop/backdrop-favorites';
import { reloadAllVersions } from './all-versions';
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

    // Le texte d'attente à l'écran ; la zone d'annonce est posée vide (elle se remplit un
    // instant après, si le chargement dure encore).
    expect(screen.getByText('Chargement des cartes…')).toBeVisible();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(await screen.findByText('3 cartes sur 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Terres de Test' })).toBeInTheDocument();
    // Le code en minuscules, et de quoi montrer tout de suite les cartes de l'appareil.
    const [code, options] = load.mock.calls[0] ?? [];
    expect(code).toBe('tst');
    expect(options?.onDeviceCards).toBeTypeOf('function');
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

  it('nomme une carte d’art une seule fois, sous son image comme à sa place', async () => {
    // Des cartes d'art fictives, décrites comme Scryfall décrit les siennes : « Nom // Nom ».
    const art = (id: string, nom: string, numero: string, avecImage: boolean) =>
      makeCard({
        id,
        collectorNumber: numero,
        name: `${nom} // ${nom}`,
        layout: 'art_series',
        typeLine: 'Card // Card',
        images: undefined,
        faces: [
          { name: nom, typeLine: 'Card', images: avecImage ? imagesOf(id) : undefined },
          { name: nom, typeLine: 'Card', images: avecImage ? imagesOf(`${id}-verso`) : undefined },
        ],
      });
    const cards = [art('a1', 'Test Ponies', '1', true), art('a2', 'Test Harbor', '2', false)];
    renderGallery(() => Promise.resolve(result({ cards })));
    expect(await screen.findByRole('img', { name: 'Test Ponies' })).toBeVisible();
    // Sans image, le nom écrit à la place de la carte.
    expect(screen.getByText('Test Harbor')).toBeVisible();
    expect(screen.getByRole('list')).not.toHaveTextContent('//');
    expect(screen.getByRole('list').querySelector('img[alt*="//"]')).toBeNull();
    // Seule la face avant est montrée.
    expect(screen.getByRole('list').querySelector('img[src*="verso"]')).toBeNull();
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

  it('met le focus dans la recherche que la loupe déplie, et le rend à la loupe en la repliant', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    const loupe = screen.getByRole('button', { name: 'Recherche et filtres' });
    expect(loupe).toHaveAttribute('aria-expanded', 'false');

    // Le champ a le focus dès le clic : on tape sans le toucher.
    await user.click(loupe);
    const champ = screen.getByRole('searchbox', { name: 'Rechercher une carte' });
    expect(champ).toHaveFocus();
    expect(loupe).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('ours');
    expect(champ).toHaveValue('ours');
    expect(screen.getByText('1 carte sur 3')).toBeVisible();

    // Échap vide d'abord la recherche, le focus toujours dans le champ…
    await user.keyboard('{Escape}');
    expect(champ).toHaveValue('');
    expect(champ).toHaveFocus();
    expect(screen.getByText('3 cartes sur 3')).toBeVisible();
    // … puis la replie : le focus revient à la loupe.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe).toHaveFocus();
    expect(loupe).toHaveAttribute('aria-expanded', 'false');

    // La loupe la rouvre puis la replie de même.
    await user.click(loupe);
    expect(screen.getByRole('searchbox', { name: 'Rechercher une carte' })).toHaveFocus();
    await user.click(loupe);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe).toHaveFocus();
  });

  it('laisse la loupe inactive pendant le chargement des cartes, puis elle met le focus dans le champ', async () => {
    const user = userEvent.setup();
    // Première visite sur un réseau lent : les cartes n'arrivent que quand on le décide.
    let arriver: (cartes: LoadSetCardsResult) => void = () => undefined;
    renderGallery(
      () =>
        new Promise<LoadSetCardsResult>((resolve) => {
          arriver = resolve;
        }),
    );
    expect(screen.getByText('Chargement des cartes…')).toBeVisible();
    const loupe = screen.getByRole('button', { name: 'Recherche et filtres' });
    expect(loupe).toBeDisabled();
    expect(loupe).toHaveAttribute('aria-expanded', 'false');

    // La toucher ne déplie rien : pas de recherche ouverte sans champ, que le toucher suivant
    // replierait au lieu d'y mettre le focus.
    await user.click(loupe);
    expect(loupe).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('searchbox')).toBeNull();

    act(() => {
      arriver(result());
    });
    expect(await screen.findByText('3 cartes sur 3')).toBeVisible();
    expect(loupe).toBeEnabled();
    expect(loupe).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('searchbox')).toBeNull();

    // Les cartes là, le premier toucher ouvre la recherche, le focus dans son champ.
    await user.click(loupe);
    expect(screen.getByRole('searchbox', { name: 'Rechercher une carte' })).toHaveFocus();
    expect(loupe).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('ours');
    expect(screen.getByText('1 carte sur 3')).toBeVisible();
  });

  it('laisse la loupe inactive quand les cartes ne se chargent pas', async () => {
    renderGallery(() => Promise.reject(new Error('hors ligne')));
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Recherche et filtres' })).toBeDisabled();
  });

  it('garde la recherche dépliée tant qu’un filtre est en cours : la loupe ramène le focus au champ', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    const loupe = screen.getByRole('button', { name: 'Recherche et filtres' });
    await user.click(loupe);
    await user.click(screen.getByRole('button', { name: 'Filtres' }));
    await user.click(screen.getByRole('checkbox', { name: 'Rouge' }));
    const champ = screen.getByRole('searchbox', { name: 'Rechercher une carte' });
    expect(champ).not.toHaveFocus();

    // Rien à replier : le filtre retient la recherche, la loupe y remet le focus.
    await user.click(loupe);
    expect(champ).toHaveFocus();
    expect(loupe).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('1 carte sur 3')).toBeVisible();
    // Échap dans le champ vide ne la replie pas non plus, et ne touche pas au filtre.
    await user.keyboard('{Escape}');
    expect(champ).toHaveFocus();
    expect(screen.getByText('1 carte sur 3')).toBeVisible();

    // Le filtre effacé, la loupe replie la recherche et reprend le focus.
    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    await user.click(loupe);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe).toHaveFocus();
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

  describe('cartes de l’appareil montrées tout de suite, renouvelées en arrière-plan', () => {
    // Des cartes gardées dans un ancien format : ni grande image, ni cadre, ni dos.
    const anciennes = cartes.map((card) => ({
      ...card,
      images: card.images && { ...card.images, large: undefined },
    }));
    // Les fraîches : la deuxième a changé de nom imprimé, et une carte est parue depuis.
    const fraiches = [
      ...cartes.map((card) => (card.id === 'c2' ? { ...card, printedName: 'Foudre' } : card)),
      makeCard({ id: 'c4', collectorNumber: '4', name: 'Bolt Wolf', typeLine: 'Creature — Wolf' }),
    ];

    /** Un cache périmé sur l'appareil, et un réseau qui ne répond que quand on le lui dit. */
    function appareilPerime() {
      let repondre: (value: LoadSetCardsResult) => void = () => undefined;
      let echouer: (error: Error) => void = () => undefined;
      const load = vi.fn<LoadSetCards>((_code, options) => {
        options?.onDeviceCards?.({ cards: anciennes, fetchedAt: new Date(2026, 11, 10) });
        return new Promise((resolve, reject) => {
          repondre = resolve;
          echouer = reject;
        });
      });
      return {
        load,
        arriver: () => {
          act(() => {
            repondre(result({ cards: fraiches, fetchedAt: new Date(2026, 11, 22) }));
          });
        },
        echouer: () => {
          act(() => {
            echouer(new Error('hors ligne'));
          });
        },
      };
    }

    it('montre les cartes d’un ancien format sans attendre le réseau, sans rien annoncer', async () => {
      const { load } = appareilPerime();
      renderGallery(load);

      expect(await screen.findByText('3 cartes sur 3')).toBeVisible();
      expect(screen.queryByText('Chargement des cartes…')).not.toBeInTheDocument();
      // Scryfall n'est pas injoignable : il n'a pas encore répondu.
      expect(screen.queryByText(/Scryfall est injoignable/)).not.toBeInTheDocument();
      // Sans grande image, la tuile montre une image que la carte a.
      expect(screen.getByRole('img', { name: 'Ours de test' })).toHaveAttribute(
        'src',
        cartes[0]?.images?.normal,
      );
      expect(screen.getByRole('button', { name: 'Recherche et filtres' })).toBeEnabled();
    });

    it('remplace les cartes à l’arrivée des fraîches en gardant la recherche, le focus et les tuiles', async () => {
      const user = userEvent.setup();
      const { load, arriver } = appareilPerime();
      renderGallery(load);
      await screen.findByText('3 cartes sur 3');
      await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
      const champ = screen.getByRole('searchbox');
      await user.type(champ, 'bolt');
      expect(screen.getByText('1 carte sur 3')).toBeVisible();
      const tuile = screen.getByRole('link', { name: /Bolt/ });

      arriver();

      // La carte parue depuis répond aussi à la recherche, restée telle quelle.
      expect(await screen.findByText('2 cartes sur 4')).toBeVisible();
      expect(champ).toHaveValue('bolt');
      expect(champ).toHaveFocus();
      // La tuile déjà à l'écran est le même élément, avec son nouveau nom : rien n'a été refait.
      expect(screen.getByRole('link', { name: /Foudre/ })).toBe(tuile);
      expect(screen.queryByText('Chargement des cartes…')).not.toBeInTheDocument();
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('prévient que Scryfall est injoignable seulement si le réseau échoue, cartes gardées', async () => {
      const { load, echouer } = appareilPerime();
      renderGallery(load);
      await screen.findByText('3 cartes sur 3');

      echouer();

      expect(await screen.findByText(/cartes en cache du 10\/12\/2026/)).toBeVisible();
      expect(screen.getByText('3 cartes sur 3')).toBeVisible();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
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
      expect(ours().getAttribute('src')).toMatch(/\/thumb\//);
      await user.click(plusGrandes());
      expect(grille()).toHaveAttribute('data-zoom', '2');
      expect(ours().getAttribute('src')).toMatch(/\/grid\//);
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

/**
 * Le cas vu par Hugo : deux plaines en français, chacune doublée, plus loin dans la
 * numérotation, d'une impression brillante qui n'existe qu'en anglais (même illustration, même
 * cadre). Et une carte restée en anglais, avec sa vraie variante à cadre étendu.
 */
const courante = { frame: '2015', borderColor: 'black', fullArt: false };
const plaine = {
  ...courante,
  oracleId: 'oracle-plaine',
  name: 'Plains',
  typeLine: 'Basic Land — Plains',
  colors: [],
  manaCost: undefined,
  cmc: 0,
};
const tour = { ...courante, oracleId: 'oracle-tour', name: 'White Tower', illustrationId: 'tour' };
const versions: Card[] = [
  makeCard({ ...tour, id: 'tour-49', collectorNumber: '49' }),
  makeCard({ ...tour, id: 'tour-120', collectorNumber: '120', frameEffects: ['extendedart'] }),
  makeCard({
    ...plaine,
    id: 'plaine-307',
    collectorNumber: '307',
    lang: 'fr',
    printedName: 'Plaine',
    illustrationId: 'pics',
  }),
  makeCard({
    ...plaine,
    id: 'plaine-317',
    collectorNumber: '317',
    lang: 'fr',
    printedName: 'Plaine',
    illustrationId: 'coupole',
  }),
  makeCard({ ...plaine, id: 'plains-482', collectorNumber: '482', illustrationId: 'pics' }),
  makeCard({ ...plaine, id: 'plains-559', collectorNumber: '559', illustrationId: 'coupole' }),
].map((c) => ({ ...c, images: imagesOf(c.id) }));

/** La galerie des versions, avec les lots que `prepare` crée (réels ou simulés). */
async function renderVersions(
  prepare?: (pools: PoolUseCases) => Promise<void>,
  path = '/extensions/tst',
) {
  const pools = createPoolUseCases({
    store: new MemoryPoolStore(),
    clock: { now: () => new Date(2026, 11, 22, 10) },
    ids: sequentialIds(),
  });
  await prepare?.(pools);
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  return renderRoute(
    path,
    makeServices({
      cardsStore: createCardsStore(() => Promise.resolve(result({ cards: versions }))),
      collectionStore: createCollectionStore(pools),
      setsStore,
    }),
  );
}

/** Les numéros de collection des cartes affichées, dans l'ordre de la grille. */
const numeros = () =>
  within(screen.getByRole('list'))
    .getAllByRole('link')
    .map((lien) => lien.getAttribute('href')?.split('/').pop());

/** Déplie la recherche, puis ses filtres. */
async function ouvrirFiltres(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));
  await user.click(screen.getByRole('button', { name: /^Filtres/ }));
}

describe('GalleryPage : une impression par version', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadAllVersions();
    reloadFavorites();
  });
  afterEach(() => {
    localStorage.clear();
    reloadAllVersions();
    reloadFavorites();
  });

  it('ne montre que l’impression française d’une carte doublée en anglais brillant', async () => {
    await renderVersions();
    // Le compteur compte ce qui est affichable : les deux doubles n'en font pas partie.
    expect(await screen.findByText('4 cartes sur 4')).toBeVisible();
    // Les deux plaines (illustrations différentes) restent, comme la variante à cadre étendu.
    expect(numeros()).toEqual(['49', '120', '307', '317']);
    expect(screen.getAllByRole('img', { name: 'Plaine' })).toHaveLength(2);
    expect(screen.queryByRole('img', { name: 'Plains' })).toBeNull();
  });

  it('montre toutes les versions avec le filtre, et s’en souvient sur l’appareil', async () => {
    const user = userEvent.setup();
    await renderVersions();
    await screen.findByText('4 cartes sur 4');
    await ouvrirFiltres(user);

    // À côté des autres filtres, avec le nombre de versions qu'il ajoute.
    const toutes = screen.getByRole('checkbox', { name: 'Toutes les versions (+ 2)' });
    expect(toutes).not.toBeChecked();
    expect(toutes.closest('fieldset')).toHaveTextContent(/^Versions/);
    expect(toutes.closest('.gallery-filters__panel')).not.toBeNull();

    await user.click(toutes);
    expect(toutes).toBeChecked();
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
    expect(numeros()).toEqual(['49', '120', '307', '317', '482', '559']);
    expect(screen.getAllByRole('img', { name: 'Plains' })).toHaveLength(2);
    expect(localStorage.getItem('compagnon-cards.toutes-versions')).toBe('oui');
    // Ce n'est pas un filtre de l'extension : ni compté, ni effacé avec eux.
    expect(screen.getByRole('button', { name: 'Filtres' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).toBeNull();

    // Le filtre reste là, avec le même nombre, pour revenir à une impression par version.
    await user.click(screen.getByRole('checkbox', { name: 'Toutes les versions (+ 2)' }));
    expect(screen.getByText('4 cartes sur 4')).toBeVisible();
    expect(numeros()).toEqual(['49', '120', '307', '317']);
    expect(localStorage.getItem('compagnon-cards.toutes-versions')).toBeNull();
  });

  it('relit le réglage gardé sur l’appareil', async () => {
    localStorage.setItem('compagnon-cards.toutes-versions', 'oui');
    reloadAllVersions();
    const user = userEvent.setup();
    await renderVersions();
    expect(await screen.findByText('6 cartes sur 6')).toBeVisible();
    await ouvrirFiltres(user);
    expect(screen.getByRole('checkbox', { name: 'Toutes les versions (+ 2)' })).toBeChecked();
  });

  it('n’affiche pas le filtre quand aucune version n’est masquée', async () => {
    const user = userEvent.setup();
    renderGallery(() => Promise.resolve(result()));
    await screen.findByText('3 cartes sur 3');
    await ouvrirFiltres(user);
    expect(screen.getByRole('checkbox', { name: 'Rouge' })).toBeVisible();
    expect(screen.queryByRole('checkbox', { name: /Toutes les versions/ })).toBeNull();
    expect(screen.queryByText('Versions')).toBeNull();
  });

  it('combine les versions et les filtres : la recherche trouve la carte sous ses deux noms', async () => {
    const user = userEvent.setup();
    await renderVersions();
    await screen.findByText('4 cartes sur 4');
    await user.click(screen.getByRole('button', { name: 'Recherche et filtres' }));

    // Le nom anglais trouve l'impression française gardée, pas son double masqué.
    await user.type(screen.getByLabelText('Rechercher une carte'), 'plains');
    expect(screen.getByText('2 cartes sur 4')).toBeVisible();
    expect(numeros()).toEqual(['307', '317']);

    await user.click(screen.getByRole('button', { name: /^Filtres/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Toutes les versions (+ 2)' }));
    expect(screen.getByText('4 cartes sur 6')).toBeVisible();
    expect(numeros()).toEqual(['307', '317', '482', '559']);
  });

  it('ne masque jamais une carte possédée, mais bien celle d’un lot simulé', async () => {
    const user = userEvent.setup();
    await renderVersions(async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
      await pools.add(lot.id, 'plains-482', 1);
      // Les cartes d'un scellé simulé ne sont pas possédées.
      const scelle = await pools.create({ set: 'tst', name: 'Scellé simulé', origin: 'virtual' });
      await pools.add(scelle.id, 'plains-559', 1);
    });
    expect(await screen.findByText('5 cartes sur 5')).toBeVisible();
    expect(numeros()).toEqual(['49', '120', '307', '317', '482']);
    await ouvrirFiltres(user);
    expect(screen.getByRole('checkbox', { name: 'Toutes les versions (+ 1)' })).toBeVisible();
  });

  it('garde à l’écran, en mode ajout, les cartes déjà dans le lot qu’on remplit', async () => {
    await renderVersions(async (pools) => {
      const scelle = await pools.create({ set: 'tst', name: 'Scellé simulé', origin: 'virtual' });
      await pools.add(scelle.id, 'plains-559', 2);
    }, '/extensions/tst?ajouter=lot-1');
    expect(await screen.findByText(/Ajout au lot « Scellé simulé »/)).toBeVisible();
    // La quantité déjà saisie reste visible sur sa tuile ; l'autre double reste masqué.
    expect(screen.getByText('5 cartes sur 5')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Ajouter Plains au lot (EN) : déjà ×2' }),
    ).toBeVisible();
    expect(screen.getAllByRole('button', { name: /^Ajouter Plains au lot/ })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Ajouter Plaine au lot' })).toHaveLength(2);
  });

  it('ne montre qu’une illustration par version pour étoiler, sauf une favorite déjà étoilée', async () => {
    // Une favorite étoilée avant que les doubles ne soient masqués : son étoile reste à portée.
    storeFavorites({ tst: ['tst/482'] });
    reloadFavorites();
    const user = userEvent.setup();
    await renderVersions();
    await screen.findByText('4 cartes sur 4');
    await ouvrirFavorites(user);

    expect(screen.getByText(/1 favorite\b/)).toBeVisible();
    expect(screen.getByText('5 cartes sur 5')).toBeVisible();
    const grille = screen.getByRole('list', { name: 'Illustrations de Terres de Test' });
    expect(within(grille).getAllByRole('button', { name: 'Favorite : Plaine' })).toHaveLength(2);
    const etoilee = within(grille).getByRole('button', { name: 'Favorite : Plains' });
    expect(etoilee).toHaveAttribute('aria-pressed', 'true');
    expect(etoilee.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/plains-482.jpg',
    );

    // Son étoile retirée, la tuile reste sous le doigt : un toucher de trop se rattrape.
    await user.click(etoilee);
    expect(screen.getByText(/0 favorite\b/)).toBeVisible();
    expect(within(grille).getByRole('button', { name: 'Favorite : Plains' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('5 cartes sur 5')).toBeVisible();

    // À la prochaine ouverture du mode, elle n'est plus qu'une version masquée comme une autre.
    await user.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(await screen.findByText('4 cartes sur 4')).toBeVisible();
    await ouvrirFavorites(user);
    expect(screen.getByText('4 cartes sur 4')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Favorite : Plains' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Favorite : Plaine' })).toHaveLength(2);
  });

  it('entoure la carte choisie pour le bandeau, même si c’est une version masquée', async () => {
    storeBannerPrefs({ tst: { ...defaultBannerPrefs(0), source: 'chosen', card: 'tst/559' } });
    const user = userEvent.setup();
    await renderVersions();
    await screen.findByText('4 cartes sur 4');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    await user.click(
      screen.getByRole('button', { name: 'Choisir une autre carte dans la galerie' }),
    );
    const grille = screen.getByRole('list', { name: 'Illustrations de Terres de Test' });
    expect(
      within(grille).getByRole('button', { name: 'Mettre dans le bandeau : Plains' }),
    ).toHaveAttribute('aria-current', 'true');
    expect(
      within(grille).getAllByRole('button', { name: 'Mettre dans le bandeau : Plaine' }),
    ).toHaveLength(2);
  });
});

describe('extension que l’appli ne propose pas (« The List », trop grande pour être chargée)', () => {
  const message =
    '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici.';

  it.each(['/extensions/plst', '/extensions/PLST/mes-cartes', '/extensions/plst/decks'])(
    'à l’adresse %s : un message clair, ni bandeau ni onglets, et rien n’est chargé',
    async (adresse) => {
      const loadSetCards = vi.fn<LoadSetCards>(() => Promise.resolve(result()));
      renderRoute(adresse, makeServices({ cardsStore: createCardsStore(loadSetCards) }));

      expect(await screen.findByRole('heading', { level: 2, name: 'The List' })).toBeVisible();
      const alerte = screen.getByRole('alert');
      expect(alerte).toHaveTextContent(message);
      expect(
        within(alerte).getByRole('link', { name: 'Voir les extensions proposées' }),
      ).toHaveAttribute('href', '/');
      // Ni attente sans fin, ni fausse erreur de réseau, ni bouton pour réessayer.
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.queryByText(/Vérifie ta connexion/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Sections de l’extension' }),
      ).not.toBeInTheDocument();
      expect(loadSetCards).not.toHaveBeenCalled();
    },
  );
});
