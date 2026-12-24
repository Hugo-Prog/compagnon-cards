import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPoolUseCases } from '../../application/collection/pools';
import { createDeckUseCases } from '../../application/decks/decks';
import type { LoadSetCards } from '../../application/cards/load-set-cards';
import type { LoadSets, LoadSetsResult } from '../../application/sets/load-sets';
import type { Card } from '../../domain/cards/card';
import { lastObserver, stubIntersectionObserver } from '../../test/fake-intersection-observer';
import { makeCard, makeSet } from '../../test/fixtures';
import { MemoryDeckStore } from '../../test/memory-deck-store';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, never, renderRoute } from '../../test/render-app';
import { simulerEcran } from '../../test/screen-width';
import { setAppearance } from '../app/appearance';
import type { AppServices } from '../app/services';
import { reloadFavorites } from '../backdrop/backdrop-favorites';
import { createCardsStore } from '../cards/cards-store';
import { createCollectionStore } from '../collection/collection-store';
import { createDecksStore } from '../decks/decks-store';
import { loadFavoriteSets, toggleFavoriteSet } from './favorite-sets';
import { createSetsStore } from './sets-store';
import { SetsPage } from './SetsPage';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  reloadFavorites();
});

const sets = [
  makeSet({ code: 'anc', name: 'Ancienne Époque', releasedAt: '2019-05-03', cardCount: 1 }),
  makeSet({ code: 'nou', name: 'Nouvelle Aube', releasedAt: '2026-11-14', cardCount: 1234 }),
  makeSet({ code: 'num', name: 'Arène Numérique', digital: true, setType: 'alchemy' }),
];

function result(overrides: Partial<LoadSetsResult> = {}): LoadSetsResult {
  return { sets, fetchedAt: new Date(2026, 11, 10), source: 'network', ...overrides };
}

function renderPage(loadSets: LoadSets) {
  const setsStore = createSetsStore(loadSets);
  renderRoute('/', makeServices({ setsStore }));
  return setsStore;
}

const noms = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .filter((li) => li.querySelector('.ext-bloc'))
    .map((li) => li.querySelector('.ext-bloc__nom')?.textContent);

/** La ligne en petites capitales de l'en-tête, sans son pictogramme. */
const surtitre = () => document.querySelector('.bandeau__surtitre')?.textContent;

describe('SetsPage', () => {
  it('affiche le chargement, puis la liste triée par date', async () => {
    renderPage(() => Promise.resolve(result()));

    expect(screen.getByRole('status')).toHaveTextContent('Chargement des extensions');
    expect(await screen.findByText('2 extensions')).toBeInTheDocument();
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
    // La date de la liste se lit dans l'en-tête (elle n'a plus sa ligne sous la recherche).
    expect(surtitre()).toBe('2 extensions · à jour le 10/12/2026');
    expect(screen.queryByText(/Liste mise à jour/)).toBeNull();
  });

  it('porte l’en-tête commun des onglets : le titre de la page, et l’état de la liste', async () => {
    let arrive: (r: LoadSetsResult) => void = () => undefined;
    renderPage(() => new Promise((resolve) => (arrive = resolve)));
    // Dès le chargement, l'écran a son titre (un seul titre de niveau 1 dans la page).
    const titre = screen.getByRole('heading', { level: 1, name: 'Extensions' });
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([titre]);
    expect(titre.closest('header')).toHaveClass('bandeau--onglet', 'bandeau--court');
    expect(screen.getByRole('region', { name: 'Extensions' })).toContainElement(titre);
    expect(surtitre()).toBe('Chargement de la liste…');
    arrive(result());
    await screen.findByText('2 extensions');
    expect(surtitre()).toBe('2 extensions · à jour le 10/12/2026');
  });

  it('compte dans l’en-tête les extensions proposées, sans la recherche ni la case', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');
    await user.click(screen.getByRole('checkbox', { name: /Afficher toutes les extensions/ }));
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher une extension' }), 'aube');
    // Le compte de la liste suit la recherche ; celui de l'en-tête dit ce que l'appli propose.
    expect(screen.getByText('1 extension pour « aube »')).toBeInTheDocument();
    expect(surtitre()).toBe('2 extensions · à jour le 10/12/2026');
  });

  it('écrit « 1 extension » au singulier dans l’en-tête', async () => {
    renderPage(() => Promise.resolve(result({ sets: sets.slice(0, 1) })));
    await vi.waitFor(() => {
      expect(surtitre()).toBe('1 extension · à jour le 10/12/2026');
    });
  });

  it('affiche code, date et nombre de cartes', async () => {
    renderPage(() => Promise.resolve(result()));
    const item = (await screen.findByText('Nouvelle Aube')).closest('li');
    expect(item).toHaveTextContent('NOU · 14 novembre 2026 · 1 234 cartes');
  });

  it('cherche par nom sans tenir compte des accents', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');

    await user.type(screen.getByRole('searchbox', { name: 'Rechercher une extension' }), 'epoque');

    expect(noms()).toEqual(['Ancienne Époque']);
    expect(screen.getByText('1 extension pour « epoque »')).toBeInTheDocument();
  });

  it('indique quand aucune extension ne correspond', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');

    await user.type(screen.getByRole('searchbox', { name: 'Rechercher une extension' }), 'dragon');
    expect(screen.getByText('Aucune extension ne correspond à « dragon ».')).toBeInTheDocument();
  });

  it('affiche toutes les extensions sur demande', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');

    await user.click(screen.getByRole('checkbox', { name: /Afficher toutes les extensions/ }));
    expect(screen.getByText('3 extensions')).toBeInTheDocument();
  });

  it('prévient quand la liste vient d’un cache périmé', async () => {
    renderPage(() => Promise.resolve(result({ source: 'stale-cache' })));
    expect(
      await screen.findByText(/Scryfall est injoignable : liste en cache du 10\/12\/2026/),
    ).toBeInTheDocument();
    // L'en-tête le dit aussi, à la place de « à jour le ».
    expect(surtitre()).toBe('2 extensions · en cache du 10/12/2026');
  });

  it('affiche une erreur et permet de réessayer', async () => {
    const user = userEvent.setup();
    const loadSets = vi
      .fn<LoadSets>()
      .mockRejectedValueOnce(new Error('hors ligne'))
      .mockResolvedValueOnce(result());
    renderPage(loadSets);

    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent('Impossible de charger la liste des extensions');
    expect(surtitre()).toBe('Liste indisponible');

    await user.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('2 extensions')).toBeInTheDocument();
    expect(loadSets).toHaveBeenCalledTimes(2);
  });

  it('mène à la galerie de chaque extension', async () => {
    renderPage(() => Promise.resolve(result()));
    const lien = await screen.findByRole('link', { name: /Nouvelle Aube/ });
    expect(lien).toHaveAttribute('href', '/extensions/nou');
  });

  it('exige les services de l’appli', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<SetsPage />)).toThrow('ServicesProvider');
  });
});

const onglet = (name: RegExp | string) =>
  within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name });
const etoile = (nom: string) => screen.getByRole('button', { name: `Favorite : ${nom}` });
const blocDe = (nom: string) => {
  const bloc = screen.getByRole('link', { name: new RegExp(`^Ouvrir ${nom}`) }).closest('li');
  if (!bloc) throw new Error(`bloc absent : ${nom}`);
  return bloc;
};

describe('recherche de l’écran Extensions', () => {
  it('se déplie par la loupe sur téléphone, et rend le focus en se repliant', async () => {
    simulerEcran(false);
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');
    const loupe = screen.getByRole('button', { name: 'Recherche' });
    expect(loupe).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('searchbox')).toBeNull();

    await user.click(loupe);
    const champ = screen.getByRole('searchbox', { name: 'Rechercher une extension' });
    expect(champ).toHaveFocus();
    await user.keyboard('epoque');
    expect(noms()).toEqual(['Ancienne Époque']);
    // Échap vide la recherche, puis la replie.
    await user.keyboard('{Escape}');
    expect(noms()).toHaveLength(2);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe).toHaveFocus();
  });

  it('reste à l’écran sur ordinateur, sans loupe : Échap ne fait que la vider', async () => {
    const user = userEvent.setup();
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');
    expect(screen.queryByRole('button', { name: 'Recherche' })).toBeNull();
    const champ = screen.getByRole('searchbox', { name: 'Rechercher une extension' });
    await user.type(champ, 'epoque{Escape}{Escape}');
    expect(champ).toHaveValue('');
    expect(champ).toHaveFocus();
  });
});

/** Le bloc d'une extension, tel que l'observe IntersectionObserver. */
const element = (code: string) => {
  const bloc = document.querySelector(`.ext-bloc[data-code="${code}"]`);
  if (!bloc) throw new Error(`bloc absent : ${code}`);
  return bloc;
};

describe('bloc d’une extension', () => {
  const cartes = Array.from({ length: 3 }, (_, i) =>
    makeCard({
      id: `nou-${String(i)}`,
      set: 'nou',
      collectorNumber: String(i + 1),
      name: `Aurore ${String(i)}`,
      artist: `Peintre ${String(i)}`,
      illustrationId: `art-${String(i)}`,
      images: {
        small: 'https://cards.example.test/s.webp',
        normal: 'https://cards.example.test/n.webp',
        artCrop: `https://cards.example.test/art/nou-${String(i)}.webp`,
      },
    }),
  );

  /** L'écran, avec les cartes de « nou » sur l'appareil. */
  function avecCartes(lues: readonly Card[] | null = cartes, plus: Partial<AppServices> = {}) {
    const readDeviceCards = vi.fn((code: string) =>
      Promise.resolve(code === 'nou' && lues ? [...lues] : null),
    );
    const services = makeServices({
      setsStore: createSetsStore(() => Promise.resolve(result())),
      readDeviceCards,
      ...plus,
    });
    return { ...renderRoute('/', services), readDeviceCards, services };
  }
  const image = (bloc: HTMLElement) => bloc.querySelector<HTMLImageElement>('.ext-bloc__image');
  /** L'image n'arrive pas. */
  const casser = (bloc: HTMLElement) => {
    const cassee = image(bloc);
    if (!cassee) throw new Error('illustration absente');
    fireEvent.error(cassee);
  };

  it('montre l’illustration d’une extension déjà sur l’appareil, sous son dégradé et créditée', async () => {
    avecCartes();
    await screen.findByText('Illustration en cours de chargement…');
    const bloc = blocDe('Nouvelle Aube');
    const illustration = image(bloc);
    if (!illustration) throw new Error('illustration absente');
    expect(illustration).toHaveAttribute('loading', 'lazy');
    // Le crédit a déjà sa place, mais n'est pas lu : rien n'est encore montré.
    const credit = bloc.querySelector('.ext-bloc__credit');
    expect(credit).toHaveAttribute('aria-hidden', 'true');
    expect(bloc.querySelector('.ext-bloc__voile')).toBeNull();

    fireEvent.load(illustration);
    expect(bloc.querySelector('.ext-bloc__voile')).not.toBeNull();
    expect(credit).not.toHaveAttribute('aria-hidden');
    expect(credit).toHaveTextContent(
      /^Aurore \d · Illustration : Peintre \d · ™ & © Wizards of the Coast$/,
    );
    expect(bloc).not.toHaveTextContent('en cours de chargement');
    expect(bloc.querySelector('.ext-bloc__filigrane')).toBeNull();
  });

  it('dit pourquoi un bloc n’a pas d’illustration, sans jamais demander de cartes à l’API', async () => {
    const loadCards = vi.fn<LoadSetCards>(() => never());
    avecCartes(cartes, { cardsStore: createCardsStore(loadCards) });
    await screen.findByText('Ouvre l’extension pour voir son illustration ici.');
    const bloc = blocDe('Ancienne Époque');
    expect(bloc).toHaveTextContent('Ouvre l’extension pour voir son illustration ici.');
    expect(image(bloc)).toBeNull();
    // Le lien reste entier.
    expect(within(bloc).getByRole('link')).toHaveAttribute('href', '/extensions/anc');
    expect(loadCards).not.toHaveBeenCalled();
  });

  it('le dit aussi quand aucune carte n’a d’illustration seule', async () => {
    avecCartes(cartes.map((c) => ({ ...c, artist: undefined })));
    expect(await screen.findByText('Pas d’illustration seule pour cette extension.')).toBeVisible();
  });

  it('ne demande pas une image JPEG d’un ancien cache : il faut rouvrir l’extension', async () => {
    let surLAppareil = cartes.map((c) => ({
      ...c,
      images: {
        ...c.images,
        small: '',
        normal: '',
        artCrop: 'https://cards.example.test/art_crop/nou.jpg?1700000000',
      },
    }));
    const setsStore = createSetsStore(() => Promise.resolve(result()));
    const { router } = renderRoute(
      '/',
      makeServices({
        setsStore,
        readDeviceCards: (code) => Promise.resolve(code === 'nou' ? surLAppareil : null),
      }),
    );
    await screen.findByText('Ouvre l’extension pour mettre à jour son illustration.');
    expect(image(blocDe('Nouvelle Aube'))).toBeNull();
    // Rouverte entre-temps, ses cartes sont à jour : le bloc la relit et s'illustre.
    await act(() => router.navigate('/guides'));
    surLAppareil = cartes as typeof surLAppareil;
    await act(() => router.navigate('/'));
    await vi.waitFor(() => {
      expect(image(blocDe('Nouvelle Aube'))).not.toBeNull();
    });
  });

  it('hors ligne, garde le bloc et redemande l’image au retour du réseau', async () => {
    const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    avecCartes();
    await screen.findByText('Illustration en cours de chargement…');
    const bloc = blocDe('Nouvelle Aube');
    casser(bloc);
    expect(bloc).toHaveTextContent('Hors ligne : l’illustration viendra à la prochaine connexion.');
    expect(image(bloc)).toBeNull();
    expect(bloc.querySelector('.ext-bloc__hors-ligne')).not.toBeNull();
    expect(blocDe('Ancienne Époque')).toHaveTextContent(
      'Hors ligne : ouvre l’extension avec du réseau pour voir son illustration.',
    );

    reseau.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(image(bloc)).not.toBeNull();
  });

  it('redemande deux fois une image ratée en étant connecté, puis dit qu’elle manque', async () => {
    avecCartes();
    await screen.findByText('Illustration en cours de chargement…');
    const bloc = blocDe('Nouvelle Aube');
    vi.useFakeTimers();
    try {
      for (const delai of [2_000, 5_000]) {
        const ratee = image(bloc);
        casser(bloc);
        // En attendant le nouvel essai : la roue, sans image cassée.
        expect(image(bloc)).toBeNull();
        expect(bloc).toHaveTextContent('Illustration en cours de chargement…');
        expect(bloc.querySelector('.ext-bloc__roue')).not.toBeNull();
        act(() => {
          vi.advanceTimersByTime(delai - 1);
        });
        expect(image(bloc)).toBeNull();
        act(() => {
          vi.advanceTimersByTime(1);
        });
        // Un élément neuf : une nouvelle requête.
        expect(image(bloc)).not.toBeNull();
        expect(image(bloc)).not.toBe(ratee);
      }
      casser(bloc);
      expect(bloc).toHaveTextContent('L’illustration n’a pas pu être chargée.');
      act(() => {
        vi.advanceTimersByTime(60_000);
      });
      expect(image(bloc)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('montre le code à la place d’un symbole introuvable, jamais une image cassée', async () => {
    const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');
    const bloc = blocDe('Nouvelle Aube');
    const symboles = () => bloc.querySelectorAll('img');
    expect(symboles()).toHaveLength(2);
    const grand = symboles()[0];
    if (!grand) throw new Error('symbole absent');
    fireEvent.error(grand);
    expect(symboles()).toHaveLength(0);
    expect(bloc.querySelector('.ext-bloc__filigrane')).toHaveTextContent('NOU');
    expect(bloc.querySelector('.ext-bloc__symbole')).toBeNull();
    // En bandeaux, il n'y a pas la place du code : le décor s'efface.
    act(() => {
      setAppearance({ setsDisplay: 'bandeaux' });
    });
    expect(bloc.querySelector('.ext-bloc__filigrane')).toBeNull();
    act(() => {
      setAppearance({ setsDisplay: 'tuiles' });
    });
    // Il est redemandé au retour du réseau.
    reseau.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(symboles()).toHaveLength(2);
  });

  it('ne lit les cartes que des blocs proches de l’écran', async () => {
    stubIntersectionObserver();
    const { readDeviceCards } = avecCartes();
    await screen.findByText('2 extensions');
    const observateur = lastObserver();
    expect(observateur.observed.size).toBe(2);

    // Le navigateur annonce d'abord chaque bloc, loin de l'écran compris.
    act(() => {
      observateur.report([element('nou'), element('anc')], false);
    });
    expect(readDeviceCards).not.toHaveBeenCalled();
    act(() => {
      observateur.report([element('nou')]);
    });
    await screen.findByText('Illustration en cours de chargement…');
    expect(readDeviceCards.mock.calls).toEqual([['nou']]);
    expect(observateur.observed.size).toBe(1);
  });

  it('lit d’abord les blocs qui viennent d’arriver, et oublie ceux qu’on a dépassés', async () => {
    stubIntersectionObserver();
    const codes = ['aaa', 'bbb', 'ccc', 'ddd'];
    let liberer: () => void = () => undefined;
    const lues: string[] = [];
    const readDeviceCards = (code: string) => {
      lues.push(code);
      return new Promise<Card[] | null>((resolve) => {
        liberer = () => {
          resolve(null);
        };
      });
    };
    const setsStore = createSetsStore(() =>
      Promise.resolve(result({ sets: codes.map((code) => makeSet({ code, name: code })) })),
    );
    renderRoute('/', makeServices({ setsStore, readDeviceCards }));
    await screen.findByText('4 extensions');
    const observateur = lastObserver();

    act(() => {
      observateur.report([element('aaa'), element('bbb'), element('ccc')]);
    });
    expect(lues).toEqual(['aaa']);
    // On défile vite : « bbb » a quitté l'écran avant son tour, « ddd » vient d'y entrer.
    act(() => {
      observateur.report([element('bbb')], false);
      observateur.report([element('ddd')]);
    });
    for (const suivante of ['ddd', 'ccc']) {
      await act(async () => {
        liberer();
        await Promise.resolve();
      });
      expect(lues.at(-1)).toBe(suivante);
    }
    await act(async () => {
      liberer();
      await Promise.resolve();
    });
    expect(lues).toEqual(['aaa', 'ddd', 'ccc']);
    // Il reprend une place s'il revient.
    act(() => {
      observateur.report([element('bbb')]);
    });
    expect(lues.at(-1)).toBe('bbb');
    await act(async () => {
      liberer();
      await Promise.resolve();
    });
  });

  it('relit au passage suivant une extension qui n’avait pas encore de cartes', async () => {
    let surLAppareil: Card[] | null = null;
    const setsStore = createSetsStore(() => Promise.resolve(result()));
    const readDeviceCards = (code: string) => Promise.resolve(code === 'nou' ? surLAppareil : null);
    const { router } = renderRoute('/', makeServices({ setsStore, readDeviceCards }));
    await vi.waitFor(() => {
      expect(blocDe('Nouvelle Aube')).toHaveTextContent('Ouvre l’extension');
    });
    await act(() => router.navigate('/guides'));
    // Gardées hors ligne depuis les Réglages, par exemple.
    surLAppareil = cartes;
    await act(() => router.navigate('/'));
    await vi.waitFor(() => {
      expect(image(blocDe('Nouvelle Aube'))).not.toBeNull();
    });
  });

  it('change d’illustration quand les étoiles ont changé entre deux passages', async () => {
    const etoiler = (carte: string) => {
      localStorage.setItem(
        'compagnon-cards.partie.favorites',
        JSON.stringify({ schemaVersion: 1, parExtension: { nou: [carte] } }),
      );
      reloadFavorites();
    };
    etoiler('nou/3');
    const { router } = avecCartes();
    await screen.findByText('Illustration en cours de chargement…');
    expect(image(blocDe('Nouvelle Aube'))?.src).toMatch(/nou-2\.webp$/);
    await act(() => router.navigate('/guides'));
    etoiler('nou/1');
    await act(() => router.navigate('/'));
    await vi.waitFor(() => {
      expect(image(blocDe('Nouvelle Aube'))?.src).toMatch(/nou-0\.webp$/);
    });
  });

  it('retrouve aussitôt ses illustrations en revenant dans l’écran', async () => {
    const { router, readDeviceCards } = avecCartes();
    await screen.findByText('Illustration en cours de chargement…');
    const avant = image(blocDe('Nouvelle Aube'))?.src;
    await act(() => router.navigate('/guides'));
    expect(screen.queryByText('2 extensions')).toBeNull();
    readDeviceCards.mockClear();
    await act(() => router.navigate('/'));
    expect(image(blocDe('Nouvelle Aube'))?.src).toBe(avant);
    expect(readDeviceCards).not.toHaveBeenCalledWith('nou');
  });

  it('montre la carte étoilée de l’extension dès qu’il y en a une', async () => {
    localStorage.setItem(
      'compagnon-cards.partie.favorites',
      JSON.stringify({ schemaVersion: 1, parExtension: { nou: ['nou/3'] } }),
    );
    reloadFavorites();
    avecCartes();
    await screen.findByText('Illustration en cours de chargement…');
    expect(image(blocDe('Nouvelle Aube'))?.src).toMatch(/nou-2\.webp$/);
  });

  it('prend les couleurs et la police de la fiche de style, en sombre', async () => {
    avecCartes(null, {
      setStyles: {
        nou: {
          set: 'nou',
          version: 1,
          representatives: [],
          styles: [
            {
              id: 'comics',
              label: 'Comics',
              tone: 'sombre',
              gradient: [10, 19, 64],
              background: '#070b24',
              title: '#ffffff',
              accent: '#ff5a5a',
              font: 'bangers',
              uppercase: true,
            },
          ],
        },
      },
    });
    await screen.findByText('2 extensions');
    const bloc = blocDe('Nouvelle Aube').querySelector<HTMLElement>('.ext-bloc');
    expect(bloc?.style.getPropertyValue('--bloc-rgb')).toBe('10 19 64');
    expect(bloc?.style.getPropertyValue('--bloc-police')).toContain('Bangers');
    expect(bloc?.querySelector('.ext-bloc__nom')).toHaveAttribute('data-capitales');
    expect(blocDe('Ancienne Époque').querySelector('.ext-bloc')).not.toHaveAttribute('style');
  });

  it('dit les cartes et les decks qu’on y a, en pastilles et dans le nom du lien', async () => {
    const pools = createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 11) },
      ids: sequentialIds(),
    });
    const lot = await pools.create({ set: 'nou', name: 'Lot' });
    await pools.add(lot.id, 'nou-1', 102);
    const decks = new MemoryDeckStore();
    for (const id of ['d1', 'd2']) {
      await decks.save({
        schemaVersion: 2,
        id,
        name: id,
        set: 'nou',
        poolIds: [lot.id],
        createdAt: new Date(2026, 11, 11),
        updatedAt: new Date(2026, 11, 11),
        cards: [],
        gathered: [],
        gatheredBasics: [],
      });
    }
    avecCartes(null, {
      collectionStore: createCollectionStore(pools),
      decksStore: createDecksStore(
        createDeckUseCases({
          store: decks,
          clock: { now: () => new Date(2026, 11, 11) },
          ids: sequentialIds('deck'),
        }),
      ),
    });
    expect(
      await screen.findByRole('link', {
        name: 'Ouvrir Nouvelle Aube : tu as 102 cartes et 2 decks gardés',
      }),
    ).toBeVisible();
    const bloc = blocDe('Nouvelle Aube');
    expect(within(bloc).getByRole('img', { name: '102 cartes' })).toHaveTextContent('102');
    expect(within(bloc).getByRole('img', { name: '2 decks gardés' })).toHaveTextContent('2');
    expect(within(blocDe('Ancienne Époque')).queryByRole('img')).toBeNull();
  });

  it('coupe un nom démesuré, mais le dit en entier au lien, à l’étoile et en infobulle', async () => {
    const nom =
      'Chroniques des Royaumes engloutis : l’Appel des profondeurs et le Retour des Marées';
    renderPage(() => Promise.resolve(result({ sets: [makeSet({ code: 'xtr', name: nom })] })));
    const lien = await screen.findByRole('link', { name: `Ouvrir ${nom}` });
    expect(lien).toHaveTextContent('Chroniques des Royaumes engloutis : l’Appel des profondeurs…');
    expect(lien).toHaveAttribute('title', nom);
    expect(etoile(nom)).toBeVisible();
  });

  it('donne à un produit spécial la forme des tuiles voisines, sans illustration', async () => {
    const user = userEvent.setup();
    const { readDeviceCards } = avecCartes();
    await user.click(await screen.findByRole('checkbox'));
    const bloc = blocDe('Arène Numérique');
    expect(bloc.querySelector('.ext-bloc--tuile.ext-bloc--neutre')).not.toBeNull();
    expect(bloc).toHaveTextContent('Produit spécial (numérique) : pas d’illustration.');
    expect(bloc).toHaveTextContent('NUM · 10 janvier 2025 · 250 cartes');
    expect(readDeviceCards).not.toHaveBeenCalledWith('num');
  });

  it('en fait un bloc bas, qui dit son type, sur téléphone et en bandeaux', async () => {
    const ecran = simulerEcran(false);
    const user = userEvent.setup();
    avecCartes();
    await user.click(await screen.findByRole('checkbox'));
    const bas = () => blocDe('Arène Numérique').querySelector('.ext-bloc--special');
    expect(bas()).toHaveTextContent(/NUM · .* · numérique/);
    expect(bas()?.querySelector('.ext-bloc__bas, .ext-bloc__filigrane')).toBeNull();
    act(() => {
      ecran.tourner(true);
    });
    expect(bas()).toBeNull();
    act(() => {
      setAppearance({ setsDisplay: 'bandeaux' });
    });
    expect(bas()).not.toBeNull();
    act(() => {
      setAppearance({ setsDisplay: 'tuiles' });
    });
  });

  it('suit le réglage « Afficher les extensions » : des bandeaux, à la date plus courte', async () => {
    act(() => {
      setAppearance({ setsDisplay: 'bandeaux' });
    });
    renderPage(() => Promise.resolve(result()));
    await screen.findByText('2 extensions');
    expect(blocDe('Nouvelle Aube').querySelector('.ext-bloc--bandeau')).not.toBeNull();
    expect(blocDe('Nouvelle Aube')).toHaveTextContent('NOU · 14 nov. 2026 · 1 234 cartes');
    act(() => {
      setAppearance({ setsDisplay: 'tuiles' });
    });
    expect(blocDe('Nouvelle Aube').querySelector('.ext-bloc--tuile')).not.toBeNull();
  });
});

describe('extensions favorites', () => {
  it('étoile une extension sans quitter la liste ni changer son ordre', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(
      '/',
      makeServices({ setsStore: createSetsStore(() => Promise.resolve(result())) }),
    );
    await screen.findByText('2 extensions');
    expect(onglet(/Favorites/)).toHaveTextContent('★ Favorites (0)');
    await user.click(etoile('Ancienne Époque'));
    expect(etoile('Ancienne Époque')).toHaveAttribute('aria-pressed', 'true');
    expect(etoile('Ancienne Époque')).toHaveFocus();
    expect(router.state.location.pathname).toBe('/');
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
    expect(onglet(/Favorites/)).toHaveTextContent('★ Favorites (1)');
    expect(loadFavoriteSets()).toEqual(['anc']);
  });

  it('les range dans leur onglet, gardé dans l’adresse, sans la case des produits spéciaux', async () => {
    toggleFavoriteSet('anc');
    // Un produit spécial étoilé y est aussi, même si la case est décochée.
    toggleFavoriteSet('num');
    const user = userEvent.setup();
    const { router } = renderRoute(
      '/',
      makeServices({ setsStore: createSetsStore(() => Promise.resolve(result())) }),
    );
    await screen.findByText('2 extensions');
    await user.click(onglet(/Favorites/));
    expect(onglet(/Favorites/)).toHaveAttribute('aria-pressed', 'true');
    expect(router.state.location.search).toBe('?vue=favorites');
    expect(screen.getByText('2 favorites')).toBeVisible();
    expect([...noms()].sort()).toEqual(['Ancienne Époque', 'Arène Numérique']);
    expect(screen.queryByRole('checkbox')).toBeNull();
    await user.click(onglet('Toutes'));
    expect(router.state.location.search).toBe('');
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
  });

  it('garde à l’écran une étoile qu’on retire, jusqu’au changement d’onglet', async () => {
    toggleFavoriteSet('anc');
    toggleFavoriteSet('nou');
    const user = userEvent.setup();
    renderRoute(
      '/?vue=favorites',
      makeServices({ setsStore: createSetsStore(() => Promise.resolve(result())) }),
    );
    await screen.findByText('2 favorites');
    await user.click(etoile('Nouvelle Aube'));
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
    expect(etoile('Nouvelle Aube')).toHaveAttribute('aria-pressed', 'false');
    expect(etoile('Nouvelle Aube')).toHaveFocus();
    expect(etoile('Nouvelle Aube')).toHaveAccessibleDescription(
      /« Nouvelle Aube » n’est plus une favorite\. Elle reste affichée ici/,
    );
    expect(screen.getByText('1 favorite')).toBeVisible();
    // Un second toucher la remet : la phrase s'en va.
    await user.click(etoile('Nouvelle Aube'));
    expect(document.querySelector('.ext-ligne__note')).toBeNull();
    expect(loadFavoriteSets()).toEqual(['anc', 'nou']);

    await user.click(etoile('Nouvelle Aube'));
    await user.click(onglet('Toutes'));
    await user.click(onglet(/Favorites/));
    expect(noms()).toEqual(['Ancienne Époque']);
  });

  it('la garde encore au retour de l’extension qu’on vient d’ouvrir', async () => {
    toggleFavoriteSet('anc');
    toggleFavoriteSet('nou');
    const user = userEvent.setup();
    const { router } = renderRoute(
      '/?vue=favorites',
      makeServices({ setsStore: createSetsStore(() => Promise.resolve(result())) }),
    );
    await screen.findByText('2 favorites');
    await user.click(etoile('Nouvelle Aube'));
    await act(() => router.navigate('/guides'));
    await act(() => router.navigate(-1));
    expect(noms()).toEqual(['Nouvelle Aube', 'Ancienne Époque']);
    expect(document.querySelector('.ext-ligne__note')).toHaveTextContent('n’est plus une favorite');
    await user.click(onglet('Toutes'));
    await user.click(onglet(/Favorites/));
    expect(noms()).toEqual(['Ancienne Époque']);
  });

  it('explique un onglet vide, et ramène à toutes les extensions', async () => {
    const user = userEvent.setup();
    renderRoute(
      '/?vue=favorites',
      makeServices({ setsStore: createSetsStore(() => Promise.resolve(result())) }),
    );
    expect(await screen.findByText('Aucune favorite')).toBeVisible();
    expect(screen.getByText(/Touche l’étoile d’une extension pour la retrouver ici/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Voir toutes les extensions' }));
    expect(noms()).toHaveLength(2);
    expect(onglet('Toutes')).toHaveFocus();
  });

  it('ne cherche que dans l’onglet ouvert, et propose de chercher partout', async () => {
    toggleFavoriteSet('anc');
    const user = userEvent.setup();
    renderRoute(
      '/?vue=favorites',
      makeServices({ setsStore: createSetsStore(() => Promise.resolve(result())) }),
    );
    await screen.findByText('1 favorite');
    const champ = screen.getByRole('searchbox', { name: 'Chercher dans tes favorites' });
    expect(champ).toHaveAttribute('placeholder', 'Chercher dans tes favorites');
    await user.type(champ, 'epoque');
    expect(screen.getByText('1 favorite pour « epoque »')).toBeVisible();
    await user.clear(champ);
    await user.type(champ, 'aube');
    // L'onglet en compte toujours une : c'est la recherche qui n'en trouve pas.
    expect(screen.getByText('Aucune favorite pour « aube »')).toBeVisible();
    expect(onglet(/Favorites/)).toHaveTextContent('★ Favorites (1)');
    expect(screen.getByText('Aucune de tes favorites ne correspond à « aube ».')).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Chercher dans toutes les extensions (1)' }),
    );
    expect(noms()).toEqual(['Nouvelle Aube']);
    expect(onglet('Toutes')).toHaveFocus();
    // Introuvable partout : rien à proposer.
    await user.click(onglet(/Favorites/));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.queryByRole('button', { name: /Chercher dans toutes/ })).toBeNull();
  });
});

describe('états de la liste', () => {
  it('montre des blocs d’attente à la bonne forme, onglets compris, pendant le chargement', () => {
    renderPage(never);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement des extensions…');
    expect(document.querySelectorAll('.ext-bloc--attente.ext-bloc--tuile')).toHaveLength(6);
    expect(onglet('Toutes')).toBeVisible();
    expect(document.querySelectorAll('.ext-bloc--attente .ext-bloc__barre')).toHaveLength(12);
    expect(screen.queryByRole('listitem')).toBeNull();
    // La case tient sa place sans se lire ni s'atteindre.
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('pose le message de chargement sous la rangée, là où viendront la case et le compte', () => {
    renderPage(never);
    const rangee = screen.getByRole('group', { name: 'Affichage' });
    const message = screen.getByRole('status');
    expect(rangee.compareDocumentPosition(message)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(message.closest('.sets__ligne')).toHaveTextContent(/Afficher toutes les extensions/);
  });

  it('donne le nombre de favorites sans attendre la liste', () => {
    toggleFavoriteSet('anc');
    toggleFavoriteSet('nou');
    renderPage(never);
    expect(onglet(/Favorites/)).toHaveTextContent('★ Favorites (2)');
  });

  it('ne laisse que le message et « Réessayer » quand la liste n’est pas venue', async () => {
    renderPage(() => Promise.reject(new Error('hors ligne')));
    await screen.findByRole('alert');
    expect(screen.queryByRole('group', { name: 'Affichage' })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.querySelector('.ext-bloc')).toBeNull();
  });
});
