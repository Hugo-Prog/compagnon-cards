import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenSealed } from '../../application/boosters/open-sealed';
import { createSealedUseCases, type SealedUseCases } from '../../application/boosters/sealed';
import { createPoolUseCases } from '../../application/collection/pools';
import type { BoosterProfile } from '../../domain/boosters/booster-profile';
import { sealedPlan } from '../../domain/boosters/opening-effects';
import type { Card } from '../../domain/cards/card';
import { makeCard, makeSet } from '../../test/fixtures';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, renderRoute } from '../../test/render-app';
import { setAppearance } from '../app/appearance';
import { storeKeywordEdits } from '../banner/keyword-edits';
import { createCardsStore } from '../cards/cards-store';
import { createCollectionStore } from '../collection/collection-store';
import { createSetsStore } from '../sets/sets-store';
import { FADE_EFFECT_MS, MAX_EFFECT_MS } from './effects/effects';
import { TAP_DELAY_MS } from './reveal/tap-guard';
import { SKIP_DELAY_MS } from './SealedOpeningPage';
import { hasSeenGestureGuide, markGestureGuideSeen } from './gesture-guide';
import { hasOpenedBooster, markBoosterOpened } from './opened-sets';
import { CHARGE_FULL_MS, CHARGE_SHOW_MS } from './use-sachet-gestures';
import { forgetSealedSessions, markOpened, openedBoosters } from './sealed-session';
import { EMPTY_BOOSTERS_MESSAGE } from './use-start-sealed';

/*
 * Le scellé simulé, de « Mes cartes » à l'écran d'ouverture : une extension fictive « tst »
 * avec un profil de booster écrit à la main (une rare, trois communes), des cartes fictives et
 * de vrais cas d'usage branchés sur une base en mémoire.
 */

const SOURCE = 'https://exemple.test/composition-tst';
const profil: BoosterProfile = {
  set: 'tst',
  version: 1,
  source: SOURCE,
  slots: [
    { label: 'Rare', count: 1, options: [{ weight: 1, rarity: ['rare', 'mythic'] }] },
    { label: 'Communes', count: 3, options: [{ weight: 1, rarity: ['common'] }] },
  ],
};

const carte = (n: number, rarity: Card['rarity'], extra: Partial<Card> = {}) =>
  makeCard({
    id: `carte-${String(n)}`,
    oracleId: `oracle-${String(n)}`,
    collectorNumber: String(n),
    name: `Carte ${String(n)}`,
    rarity,
    artist: `Artiste ${String(n)}`,
    illustrationId: `illu-${String(n)}`,
    images: {
      small: `https://cards.example.test/small/${String(n)}.jpg`,
      normal: `https://cards.example.test/normal/${String(n)}.jpg`,
      artCrop: `https://cards.example.test/art_crop/${String(n)}.jpg`,
    },
    ...extra,
  });
const cartes: Card[] = [
  carte(1, 'mythic', { typeLine: 'Legendary Creature — Hero', name: 'Héros de Test' }),
  carte(2, 'rare'),
  carte(3, 'rare'),
  ...[4, 5, 6, 7, 8, 9].map((n) => carte(n, 'common')),
];

function preparer(options: { profile?: boolean; seed?: string; cards?: Card[] } = {}) {
  const store = new MemoryPoolStore();
  const clock = { now: () => new Date(2026, 11, 21, 18, 30) };
  const pools = createPoolUseCases({ store, clock, ids: sequentialIds() });
  const hasProfile = options.profile !== false;
  let graines = 0;
  // Les cartes chargées à chaque ouverture : un test peut les changer entre deux.
  const chargees = { cartes: options.cards ?? cartes };
  const sealed: SealedUseCases = createSealedUseCases({
    openSealed: createOpenSealed({
      profileOf: (code) => (hasProfile && code === 'tst' ? profil : undefined),
      loadCards: () => Promise.resolve(chargees.cartes),
      newSeed: () => {
        graines += 1;
        return options.seed ?? `graine-${String(graines)}`;
      },
    }),
    hasProfile: (code) => hasProfile && code === 'tst',
    sourceOf: (code) => (hasProfile && code === 'tst' ? SOURCE : undefined),
    pools,
    clock,
  });
  const services = makeServices({
    sealed,
    collectionStore: createCollectionStore(pools),
    cardsStore: createCardsStore(() =>
      Promise.resolve({ cards: cartes, fetchedAt: new Date(), source: 'cache' }),
    ),
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
  });
  return { services, pools, store, sealed, chargees };
}

beforeEach(() => {
  localStorage.clear();
  forgetSealedSessions();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setAppearance({ motion: 'completes' });
});

/** Un téléphone : pas de souris qui survole, aucune préférence d'animations réduites. */
function telephone() {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

/** Le sachet du milieu du carrousel (le seul que voient les lecteurs d'écran). */
const boosterActif = () => screen.getByRole('group', { name: /^Sachet \d sur 6/ });

describe('Nouveau lot dans Mes cartes', () => {
  it('propose ses vraies cartes et le scellé simulé, avec la source des taux', async () => {
    const { services } = preparer();
    renderRoute('/extensions/tst/mes-cartes', services);

    const section = await screen.findByRole('region', { name: 'Nouveau lot' });
    expect(within(section).getByText('Mes vraies cartes')).toBeVisible();
    expect(within(section).getByLabelText('Nom du lot')).toBeVisible();
    const scelle = within(section).getByRole('button', { name: /Scellé simulé/ });
    expect(scelle).toHaveTextContent('6 Play Boosters ouverts par l’appli, pour s’entraîner');
    expect(scelle).not.toHaveAttribute('aria-disabled');
    expect(within(section).getByText('Simulation approximative')).toBeVisible();
    expect(within(section).getByRole('link', { name: /Source des taux/ })).toHaveAttribute(
      'href',
      SOURCE,
    );
  });

  it('désactive le scellé simulé quand la composition des boosters n’est pas décrite', async () => {
    const { services, store } = preparer({ profile: false });
    const user = userEvent.setup();
    renderRoute('/extensions/tst/mes-cartes', services);

    const scelle = await screen.findByRole('button', { name: /Scellé simulé/ });
    expect(scelle).toHaveAttribute('aria-disabled', 'true');
    expect(scelle).toHaveAccessibleDescription(
      'La composition des boosters de cette extension n’est pas encore décrite.',
    );
    expect(screen.queryByText('Simulation approximative')).not.toBeInTheDocument();
    await user.click(scelle);
    expect(store.pools.size).toBe(0);
  });

  it('commence un scellé : le lot simulé est créé et l’écran d’ouverture montre 6 sachets', async () => {
    const { services, store } = preparer();
    const user = userEvent.setup();
    const { router } = renderRoute('/extensions/tst/mes-cartes', services);

    await user.click(await screen.findByRole('button', { name: /Scellé simulé/ }));

    expect(await screen.findByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/extensions/tst/scelle/lot-1');
    expect(store.pools.get('lot-1')).toMatchObject({
      name: 'Scellé simulé du 21/12',
      origin: 'virtual',
      seed: 'graine-1',
    });
    // Le lot est aussitôt dans la collection.
    expect(services.collectionStore.getState().pools.map((p) => p.id)).toEqual(['lot-1']);
    expect(document.querySelectorAll('.sachet')).toHaveLength(6);
    expect(screen.getByText('Simulation approximative')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Retour au lot' })).toHaveAttribute(
      'href',
      '/extensions/tst/mes-cartes/lot-1',
    );
    // Le sachet du milieu : titre de l'extension, nombre de cartes, crédit de l'illustration.
    const sachet = boosterActif();
    expect(within(sachet).getByText('Terres de Test')).toBeVisible();
    expect(within(sachet).getByText('Booster simulé · 4 cartes')).toBeVisible();
    expect(within(sachet).getByText(/^Illustration : Artiste \d · ™ & © Wizards/)).toBeVisible();
  });

  it('orne les sachets des cartes dont le nom porte un mot-clé ajouté dans les Réglages', async () => {
    /** Les numéros des cartes montrées sur les six sachets, d'après leurs crédits. */
    const cartesDesSachets = () =>
      [...document.querySelectorAll('.sachet')]
        .map((sachet) => /Illustration : Artiste (\d)/.exec(sachet.textContent)?.[1])
        .sort();
    const user = userEvent.setup();

    // Sans réglage : la mythique, les deux rares, puis trois communes au gré de la graine.
    const sans = preparer({ seed: 'graine-mots' });
    const premier = renderRoute('/extensions/tst/mes-cartes', sans.services);
    await user.click(await screen.findByRole('button', { name: /Scellé simulé/ }));
    await screen.findByRole('heading', { name: 'Booster 1 sur 6' });
    const auHasard = cartesDesSachets();
    expect(auHasard).toHaveLength(6);
    expect(auHasard).not.toEqual(['1', '2', '3', '7', '8', '9']);
    premier.unmount();

    // Trois communes nommées dans les Réglages : ce sont elles, avec la mythique et les rares.
    forgetSealedSessions();
    storeKeywordEdits('tst', { added: ['Carte 7', 'Carte 8', 'Carte 9'], removed: [] });
    const avec = preparer({ seed: 'graine-mots' });
    renderRoute('/extensions/tst/mes-cartes', avec.services);
    await user.click(await screen.findByRole('button', { name: /Scellé simulé/ }));
    await screen.findByRole('heading', { name: 'Booster 1 sur 6' });
    expect(cartesDesSachets()).toEqual(['1', '2', '3', '7', '8', '9']);
  });

  it('dit pourquoi les boosters ne s’ouvrent pas quand les cartes manquent', async () => {
    const { services } = preparer();
    services.sealed.start = () => Promise.reject(new Error('hors ligne'));
    const user = userEvent.setup();
    renderRoute('/extensions/tst/mes-cartes', services);

    await user.click(await screen.findByRole('button', { name: /Scellé simulé/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Impossible d’ouvrir les boosters : les cartes de l’extension n’ont pas pu être chargées.',
    );
  });
});

describe('boosters sans aucune carte', () => {
  /** Des cartes auxquelles le profil ne répond pas : ni rare, ni mythique, ni commune. */
  const sansReponse = [10, 11, 12].map((n) => carte(n, 'uncommon'));

  it('ne crée pas de lot vide et dit pourquoi, sans quitter « Mes cartes »', async () => {
    const { services, store } = preparer({ cards: sansReponse });
    const user = userEvent.setup();
    const { router } = renderRoute('/extensions/tst/mes-cartes', services);

    await user.click(await screen.findByRole('button', { name: /Scellé simulé/ }));

    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent(EMPTY_BOOSTERS_MESSAGE);
    expect(alerte).toHaveTextContent('Les boosters sont sortis vides');
    expect(alerte).toHaveTextContent('Aucun lot n’a été créé.');
    expect(store.pools.size).toBe(0);
    expect(services.collectionStore.getState().pools).toEqual([]);
    expect(router.state.location.pathname).toBe('/extensions/tst/mes-cartes');
    // Le bouton reste utilisable pour réessayer.
    expect(screen.getByRole('button', { name: /Scellé simulé/ })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('ouvre des sachets pleins quand aucune carte n’est marquée « dans les boosters »', async () => {
    // Extension récente vue en français : toutes ses impressions à `booster: false`.
    const { services, store } = preparer({
      cards: cartes.map((c) => ({ ...c, lang: 'fr', booster: false })),
    });
    const user = userEvent.setup();
    renderRoute('/extensions/tst/mes-cartes', services);

    await user.click(await screen.findByRole('button', { name: /Scellé simulé/ }));

    expect(await screen.findByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(within(boosterActif()).getByText('Booster simulé · 4 cartes')).toBeVisible();
    expect(store.pools.get('lot-1')?.cards.reduce((n, e) => n + e.qty, 0)).toBe(24);
  });

  it.each([
    ['rien ne répond toujours au profil', sansReponse],
    ['les cartes répondent maintenant au profil', cartes],
  ])(
    'ne montre aucun sachet pour un lot vide créé avant le garde-fou (%s)',
    async (_cas, chargeesMaintenant) => {
      const { services, pools } = preparer({ cards: chargeesMaintenant });
      const vide = await pools.createSimulated({ set: 'tst', name: 'Vide', cards: [], seed: 'g' });
      renderRoute(`/extensions/tst/scelle/${vide.id}`, services);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Ce lot simulé est vide : il n’y a pas de boosters à rouvrir. Tu peux le supprimer, puis lancer un nouveau scellé simulé depuis « Mes cartes ».',
      );
      expect(document.querySelectorAll('.sachet')).toHaveLength(0);
      expect(screen.queryByRole('button', { name: 'Ouvrir' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Retour au lot' })).toHaveAttribute(
        'href',
        `/extensions/tst/mes-cartes/${vide.id}`,
      );
    },
  );

  it('dit, depuis le bilan, qu’une nouvelle ouverture sort vide, sans créer de lot', async () => {
    const { services, store, sealed, chargees } = preparer();
    const started = await sealed.start('tst');
    if (started.kind !== 'started') throw new Error('scellé non commencé');
    // Les 6 boosters sont déjà ouverts : l'écran montre le bilan.
    for (let i = 0; i < 6; i += 1) markOpened(started.poolId, i);
    const user = userEvent.setup();
    const { router } = renderRoute(`/extensions/tst/scelle/${started.poolId}`, services);
    const nouvelle = await screen.findByRole('button', { name: 'Nouvelle ouverture' });

    chargees.cartes = sansReponse;
    await user.click(nouvelle);

    expect(await screen.findByRole('alert')).toHaveTextContent(EMPTY_BOOSTERS_MESSAGE);
    expect(store.pools.size).toBe(1);
    expect(router.state.location.pathname).toBe(`/extensions/tst/scelle/${started.poolId}`);
  });
});

describe('écran d’ouverture', () => {
  /** Un scellé déjà commencé, rouvert depuis sa graine (écran rechargé). */
  async function ouvrir(options: { seed?: string } = {}) {
    const prepared = preparer(options);
    const started = await prepared.sealed.start('tst');
    if (started.kind !== 'started') throw new Error('scellé non commencé');
    forgetSealedSessions();
    const view = renderRoute(`/extensions/tst/scelle/${started.poolId}`, prepared.services);
    await screen.findByRole('heading', { name: 'Booster 1 sur 6' });
    // Les cartes de l'extension sont chargées avant la suite (souvent sous minuteurs simulés) :
    // sans elles, le bilan n'aurait pas de quoi nommer les rares.
    await waitFor(() => {
      expect(prepared.services.cardsStore.getState().bySet.tst?.status).toBe('ready');
    });
    return { ...prepared, ...view, user: userEvent.setup() };
  }

  it('rouvre les boosters d’un lot simulé à partir de sa graine', async () => {
    await ouvrir();
    expect(screen.getByRole('region', { name: 'Les boosters du scellé' })).toBeVisible();
    expect(boosterActif()).toHaveAccessibleName('Sachet 1 sur 6');
    const fil = screen.getByRole('list', { name: 'Aucun booster ouvert sur 6, le 1er en cours' });
    expect(fil.children).toHaveLength(6);
    expect(screen.getByText('Contenu de fan non officiel')).toBeInTheDocument();
  });

  it('tourne avec les flèches, les points et le clavier', async () => {
    const { user } = await ouvrir();
    await user.click(screen.getByRole('button', { name: 'Sachet suivant' }));
    expect(boosterActif()).toHaveAccessibleName('Sachet 2 sur 6');
    await user.click(screen.getByRole('button', { name: 'Sachet précédent' }));
    await user.click(screen.getByRole('button', { name: 'Sachet précédent' }));
    expect(boosterActif()).toHaveAccessibleName('Sachet 6 sur 6');

    const points = screen.getByRole('group', { name: 'Choisir un sachet' });
    await user.click(within(points).getByRole('button', { name: 'Sachet 4 sur 6' }));
    expect(boosterActif()).toHaveAccessibleName('Sachet 4 sur 6');
    // Le titre donne le rang dans l'ordre d'ouverture, pas la place du sachet dans le carrousel.
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(within(points).getByRole('button', { name: 'Sachet 4 sur 6' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    const scene = screen.getByRole('region', { name: 'Les boosters du scellé' });
    scene.focus();
    await user.keyboard('{ArrowRight}');
    expect(boosterActif()).toHaveAccessibleName('Sachet 5 sur 6');
    await user.keyboard('{Home}');
    expect(boosterActif()).toHaveAccessibleName('Sachet 1 sur 6');
    await user.keyboard('{End}');
    expect(boosterActif()).toHaveAccessibleName('Sachet 6 sur 6');
    await user.keyboard('{ArrowLeft}');
    expect(boosterActif()).toHaveAccessibleName('Sachet 5 sur 6');
  });

  it('tourne en glissant le doigt ; un toucher ne tourne pas', async () => {
    await ouvrir();
    const scene = screen.getByRole('region', { name: 'Les boosters du scellé' });
    // Glissement vers la gauche : le booster suivant.
    fireEvent.pointerDown(scene, { pointerId: 1, button: 0, clientX: 300 });
    fireEvent.pointerMove(scene, { pointerId: 1, clientX: 150 });
    fireEvent.pointerUp(scene, { pointerId: 1, clientX: 150 });
    expect(boosterActif()).toHaveAccessibleName('Sachet 2 sur 6');
    // Un toucher sur place.
    fireEvent.pointerDown(scene, { pointerId: 2, button: 0, clientX: 200 });
    fireEvent.pointerUp(scene, { pointerId: 2, clientX: 203 });
    expect(boosterActif()).toHaveAccessibleName('Sachet 2 sur 6');
  });

  /** La scène de l'ouverture en cours (ou celle des cartes face cachée). */
  const scene = () => document.querySelector<HTMLElement>('.ouverture');
  /** La zone des gestes du sachet du milieu, avec un sachet de 200 × 300 px. */
  function zoneDesGestes(): HTMLElement {
    const zone = boosterActif().querySelector<HTMLElement>('.geste');
    const sachet = zone?.querySelector<HTMLElement>('.sachet');
    if (!zone || !sachet) throw new Error('zone des gestes absente');
    sachet.getBoundingClientRect = () => new DOMRect(0, 0, 200, 300);
    return zone;
  }
  /** Trace un geste sur le sachet : les points (x, y) du doigt, de l'appui au relâchement. */
  function tracer(points: readonly (readonly [number, number])[]) {
    const zone = zoneDesGestes();
    const [first, ...rest] = points;
    if (!first) return;
    fireEvent.pointerDown(zone, { pointerId: 7, button: 0, clientX: first[0], clientY: first[1] });
    for (const [x, y] of rest)
      fireEvent.pointerMove(zone, { pointerId: 7, clientX: x, clientY: y });
    const last = rest[rest.length - 1] ?? first;
    fireEvent.pointerUp(zone, { pointerId: 7, clientX: last[0], clientY: last[1] });
  }
  /** Laisse l'effet en cours aller jusqu'au bout. */
  function finirEffet(ms = MAX_EFFECT_MS) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }
  /** La pile des cartes face cachée, en grand : c'est elle le bouton qui retourne la première. */
  const pile = () =>
    screen.getByRole('button', { name: /cartes face cachée : retourner la première carte$/ });
  /** Après l'effet : toucher la pile, passer au résumé, puis au booster suivant (ou au bilan). */
  function passerAuSuivant() {
    fireEvent.click(pile());
    fireEvent.click(screen.getByRole('button', { name: 'Résumé' }));
    poserLaCarte();
    fireEvent.click(screen.getByRole('button', { name: /^(Booster \d sur 6|Voir le bilan)$/ }));
  }

  it('« Ouvrir » joue l’effet prévu, puis les cartes attendent face cachée', async () => {
    await ouvrir();
    vi.useFakeTimers();
    expect(hasOpenedBooster('tst')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    // Le tout premier booster de l'extension : l'ouverture signature (cinq couleurs par défaut).
    expect(scene()).toHaveAttribute('data-effet', 'cinq-couleurs');
    expect(scene()).toHaveClass('ouverture--cinq-couleurs');
    expect(document.querySelectorAll('.fx-orbe')).toHaveLength(5);
    expect(hasOpenedBooster('tst')).toBe(true);
    expect(screen.getByText(/^Ouverture du booster 1 : Cinq orbes/)).toBeInTheDocument();
    // Pendant l'effet, le carrousel ne tourne plus ; le bouton principal propose de passer.
    expect(document.querySelector('.carrousel')).toHaveClass('carrousel--verrouille');
    expect(screen.getByRole('button', { name: 'Passer' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    // Les cartes sortent du sachet face cachée, pendant l'effet.
    expect(
      screen.getByRole('img', { name: '4 cartes face cachée, prêtes à être révélées' }),
    ).toBeInTheDocument();

    finirEffet();
    // Les 4 cartes du booster, face cachée, en une grande pile, sans sachet ni carrousel : la
    // pile est le bouton (plus de « Révéler les cartes »), et elle prend le focus du clavier.
    expect(pile()).toBeVisible();
    expect(pile()).toHaveAccessibleName('4 cartes face cachée : retourner la première carte');
    expect(pile()).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Révéler les cartes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Passer' })).toBeNull();
    expect(screen.getByText('Touche la pile pour retourner la première carte')).toBeVisible();
    expect(screen.getByText('4 cartes, face cachée')).toBeVisible();
    expect(document.querySelectorAll('.paquet__carte')).toHaveLength(4);
    expect(document.querySelectorAll('.dos__dessin')).toHaveLength(4);
    expect(document.querySelector('.sachet')).toBeNull();
    expect(document.querySelector('.carrousel')).toBeNull();
    expect(document.querySelector('main')).toHaveClass('scelle--pret');
    // « Simulation approximative » et la mention de contenu de fan restent en vue ; le badge
    // est sous l'en-tête, là où il sera pendant la révélation.
    expect(screen.getByText('Simulation approximative')).toBeVisible();
    expect(screen.getByText('Simulation approximative').closest('p')).toHaveClass(
      'scelle__simulation',
    );
    expect(screen.getByText('Contenu de fan non officiel')).toBeVisible();
    expect(screen.getByText(/^Booster 1 ouvert : 4 cartes face cachée/)).toBeInTheDocument();
    // Les cartes du booster 1 attendent : le titre reste sur lui.
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();

    passerAuSuivant();
    expect(screen.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
    expect(boosterActif()).toHaveAccessibleName('Sachet 2 sur 6');
    const points = screen.getByRole('group', { name: 'Choisir un sachet' });
    expect(
      within(points).getByRole('button', { name: 'Sachet 1 sur 6, déjà ouvert' }),
    ).toBeInTheDocument();

    // Revenir sur un booster ouvert : il est marqué, on ne le rouvre pas.
    fireEvent.click(screen.getByRole('button', { name: 'Sachet précédent' }));
    expect(boosterActif()).toHaveAccessibleName('Sachet 1 sur 6, déjà ouvert');
    expect(screen.getByRole('button', { name: 'Déjà ouvert' })).toBeDisabled();
  });

  it('numérote les boosters dans l’ordre d’ouverture, avec le fil d’Ariane', async () => {
    await ouvrir();
    vi.useFakeTimers();
    const fil = () => document.querySelector<HTMLElement>('.scelle__barres');
    const etats = () =>
      [...(fil()?.children ?? [])].map((li) =>
        li.classList.contains('scelle__barre--ouvert')
          ? 'ouvert'
          : li.classList.contains('scelle__barre--en-cours')
            ? 'en cours'
            : '—',
      );

    // Le 4e sachet du carrousel, ouvert en premier : c'est le booster 1 sur 6.
    const points = screen.getByRole('group', { name: 'Choisir un sachet' });
    fireEvent.click(within(points).getByRole('button', { name: 'Sachet 4 sur 6' }));
    expect(boosterActif()).toHaveAccessibleName('Sachet 4 sur 6');
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(etats()).toEqual(['en cours', '—', '—', '—', '—', '—']);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(screen.getByText(/^Ouverture du booster 1 : /)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    finirEffet();
    expect(screen.getByText(/^Booster 1 ouvert : 4 cartes face cachée/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    fireEvent.click(pile());
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Résumé' }));

    // Le résumé garde son rang ; le bouton mène au booster 2 sur 6, sans « suivant ».
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(etats()).toEqual(['en cours', '—', '—', '—', '—', '—']);
    expect(screen.queryByRole('button', { name: /suivant \(/ })).not.toBeInTheDocument();
    const suivant = screen.getByRole('button', { name: 'Booster 2 sur 6' });
    expect(suivant).toHaveTextContent('Booster 2 sur 6 →');
    poserLaCarte();
    fireEvent.click(suivant);

    // Le carrousel passe au 5e sachet : le booster 2 sur 6, un ouvert et un en cours.
    expect(boosterActif()).toHaveAccessibleName('Sachet 5 sur 6');
    expect(screen.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
    expect(screen.getByText('Booster 2 sur 6, prêt à être ouvert.')).toBeInTheDocument();
    expect(etats()).toEqual(['ouvert', 'en cours', '—', '—', '—', '—']);
    expect(fil()).toHaveAccessibleName('1 booster ouvert sur 6, le 2e en cours');
    expect(fil()?.children[1]).toHaveAttribute('aria-current', 'step');
    expect(fil()?.children[0]).toHaveTextContent('Booster 1 ouvert');
    expect(fil()?.children[1]).toHaveTextContent('Booster 2 en cours');
    expect(fil()?.children[2]).toHaveTextContent('Booster 3 à ouvrir');
    // Les points gardent la place du sachet, sous un autre nom que le titre : aucun point ne
    // s'appelle « Booster 2 sur 6 » alors qu'il désignerait un autre sachet.
    const pointsApres = screen.getByRole('group', { name: 'Choisir un sachet' });
    expect(within(pointsApres).queryByRole('button', { name: /^Booster/ })).not.toBeInTheDocument();
    expect(within(pointsApres).getByRole('button', { name: 'Sachet 2 sur 6' })).toBeInTheDocument();
    // Revenir sur le sachet déjà ouvert ne change ni le titre ni le fil.
    fireEvent.click(screen.getByRole('button', { name: 'Sachet précédent' }));
    expect(boosterActif()).toHaveAccessibleName('Sachet 4 sur 6, déjà ouvert');
    expect(screen.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
  });

  it('ouvre les 6 boosters, jusqu’au dernier', async () => {
    await ouvrir();
    vi.useFakeTimers();
    for (let i = 1; i <= 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
      finirEffet();
      passerAuSuivant();
    }
    expect(screen.getByRole('heading', { name: 'Ton scellé est prêt' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Voir le lot' })).toHaveAttribute(
      'href',
      '/extensions/tst/mes-cartes/lot-1',
    );
    expect(screen.getByText(/Les 6 boosters sont ouverts/)).toBeInTheDocument();
  });

  /** La carte de la révélation (un bouton, qui retourne la suivante ou mène au résumé). */
  const carteRevelee = () =>
    within(screen.getByRole('region', { name: 'Révélation des cartes' })).getByRole('button', {
      name: /Carte suivante$|Voir le résumé$/,
    });
  /** La pile des cartes encore face cachée, à côté de la carte révélée (absente à la fin). */
  const pileRestante = () =>
    within(screen.getByRole('region', { name: 'Révélation des cartes' })).queryByRole('button', {
      name: /restantes? : retourner la suivante$/,
    });

  /**
   * Laisse passer le délai après lequel un appui compte : sur la carte révélée qui vient
   * d'arriver, sur « Tout dévoiler » devant la pile, sur les boutons du résumé.
   */
  function poserLaCarte() {
    act(() => {
      vi.advanceTimersByTime(TAP_DELAY_MS);
    });
  }

  it('demande l’image de la première carte dès que le booster s’ouvre', async () => {
    // Les images que l'écran demande au navigateur sans les afficher.
    const demandees: { src: string }[] = [];
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        srcset = '';
        sizes = '';
        constructor() {
          demandees.push(this);
        }
      },
    );
    await ouvrir();
    vi.useFakeTimers();
    // Devant le carrousel, rien n'est demandé : on ne sait pas encore quel booster sera ouvert.
    expect(demandees).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    // Pendant l'effet d'ouverture : l'image de la première carte du booster, et elle seule.
    expect(demandees).toHaveLength(1);
    const premiere = demandees[0]?.src ?? '';
    expect(premiere).toMatch(/^https:\/\/cards\.example\.test\/normal\/\d+\.jpg$/);
    act(() => {
      vi.advanceTimersByTime(SKIP_DELAY_MS);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Passer' }));
    // Devant la pile, rien de plus ; quand on la touche, la carte retournée a cette image-là,
    // et l'image de la carte suivante est demandée à son tour.
    expect(demandees).toHaveLength(1);
    fireEvent.click(pile());
    expect(document.querySelector('.revelation .carte-image')).toHaveAttribute('src', premiere);
    expect(demandees).toHaveLength(2);
    expect(demandees[1]?.src).not.toBe(premiere);
  });

  it('révèle les cartes une à une, la rare ou la mythique en dernier, puis le résumé', async () => {
    await ouvrir();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    // Le second clic d'un double-clic sur « Ouvrir » tombe sur « Passer » : il est ignoré.
    const passer = screen.getByRole('button', { name: 'Passer' });
    expect(passer).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(passer);
    expect(screen.getByRole('button', { name: 'Passer' })).toBe(passer);
    act(() => {
      vi.advanceTimersByTime(SKIP_DELAY_MS);
    });
    expect(passer).not.toHaveAttribute('aria-disabled');
    // « Passer » termine alors l'effet aussitôt : la pile attend, et la toucher retourne la
    // première carte, sans bouton « Révéler les cartes ».
    fireEvent.click(passer);
    fireEvent.click(pile());
    // Le second appui d'un double appui sur la pile tombe sur la carte, qui vient d'arriver à sa
    // place : il est ignoré, la première carte reste en vue.
    fireEvent.click(carteRevelee());

    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    // « Simulation approximative » reste en vue pendant la révélation, à côté de « Résumé ».
    expect(screen.getByText('Simulation approximative')).toBeVisible();
    expect(screen.getByText('Carte 1 sur 4')).toBeVisible();
    expect(screen.getByText(/^Carte 1 sur 4\. Commune : /)).toBeInTheDocument();
    expect(carteRevelee()).toHaveFocus();
    // Le dos de la carte retournée, et les 3 cartes encore face cachée, en pile.
    expect(document.querySelectorAll('.carte3d__dos .dos__dessin')).toHaveLength(1);
    expect(document.querySelectorAll('.revelation__reste .dos__dessin')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Résumé' })).toBeVisible();
    // Trois communes : chacune est déjà retournée, un toucher retourne la suivante.
    for (let i = 1; i <= 3; i += 1) {
      expect(screen.getByText(`Carte ${String(i)} sur 4`)).toBeVisible();
      expect(screen.getByText('Commune')).toBeVisible();
      expect(document.querySelector('.carte3d--retournee')).not.toBeNull();
      expect(pileRestante()).toHaveTextContent(
        i === 3 ? '1 carte restante' : `${String(4 - i)} cartes restantes`,
      );
      // Toucher la carte ou la pile revient au même : une fois sur deux, la pile. Un appui ne
      // compte qu'une fois la carte posée (`TAP_DELAY_MS`).
      poserLaCarte();
      fireEvent.click(i === 2 ? (pileRestante() ?? carteRevelee()) : carteRevelee());
    }
    expect(screen.getByText('Carte 4 sur 4')).toBeVisible();
    expect(screen.getByText(/^(Rare|Mythique)$/)).toBeVisible();
    expect(document.querySelector('.fx-rev-scene')).not.toBeNull();
    // La dernière carte : plus de pile, ni de compte à zéro.
    expect(pileRestante()).toBeNull();
    expect(screen.queryByText(/restante/)).toBeNull();
    poserLaCarte();
    fireEvent.click(carteRevelee());

    // Le résumé : 4 cartes, la légende, le booster suivant.
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(document.querySelectorAll('.resume__carte')).toHaveLength(4);
    expect(screen.getByRole('list', { name: 'Raretés du booster' })).toHaveTextContent(
      /3 communes/,
    );
    // Revoir une à une : la révélation reprend à la première carte.
    poserLaCarte();
    fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
    expect(screen.getByText('Carte 1 sur 4')).toBeVisible();
    expect(carteRevelee()).toHaveAccessibleName(/, Commune\. Carte suivante$/);
    expect(carteRevelee()).toHaveFocus();
    expect(pileRestante()).toHaveTextContent('3 cartes restantes');
    fireEvent.click(screen.getByRole('button', { name: 'Résumé' }));
    poserLaCarte();
    fireEvent.click(screen.getByRole('button', { name: 'Booster 2 sur 6' }));
    expect(screen.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
    expect(boosterActif()).toHaveAccessibleName('Sachet 2 sur 6');
    // Le focus du clavier revient sur « Ouvrir », pas sur la page.
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toHaveFocus();
  });

  /** « Tout dévoiler », sous la pile face cachée puis sous la carte révélée. */
  const toutDevoiler = () => screen.getByRole('button', { name: /^Tout dévoiler/ });
  /** Les cartes du résumé, dans l'ordre : leur nom et leur rareté. */
  const cartesDuResume = () =>
    [...document.querySelectorAll('.resume__image')].map((b) => b.getAttribute('aria-label'));

  it('« Tout dévoiler », sous la pile, mène droit au résumé du booster', async () => {
    await ouvrir();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    finirEffet();
    expect(pile()).toHaveFocus();
    expect(toutDevoiler()).toHaveAccessibleName(
      'Tout dévoiler : voir les 4 cartes du booster d’un coup',
    );
    // Il arrive là où était « Passer » : un appui trop rapproché ne compte pas.
    fireEvent.click(toutDevoiler());
    expect(pile()).toBeVisible();
    poserLaCarte();
    fireEvent.click(toutDevoiler());

    // Le résumé existant, avec toutes les cartes du booster : aucune n'a été retournée une à une.
    expect(document.querySelector('main')).toHaveClass('scelle--resume');
    expect(screen.queryByRole('region', { name: 'Révélation des cartes' })).toBeNull();
    expect(document.querySelectorAll('.resume__carte')).toHaveLength(4);
    expect(screen.getByRole('list', { name: 'Raretés du booster' })).toHaveTextContent(
      /3 communes/,
    );
    // Le focus du clavier est sur le titre du résumé ; les lecteurs d'écran l'apprennent.
    expect(screen.getByRole('heading', { name: 'Les 4 cartes du booster' })).toHaveFocus();
    expect(
      screen.getByText('Les 4 cartes du booster sont dévoilées : résumé du booster.'),
    ).toBeInTheDocument();
    // Le titre, le badge et la mention restent ; « Résumé › » n'a plus lieu d'être.
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(screen.getByText('Simulation approximative')).toBeVisible();
    expect(screen.getByText('Contenu de fan non officiel')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Résumé' })).toBeNull();

    // Le second appui d'un double appui tombe sur les boutons du résumé : il ne compte pas.
    fireEvent.click(screen.getByRole('button', { name: 'Booster 2 sur 6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
    expect(document.querySelector('main')).toHaveClass('scelle--resume');
    // Ensuite, on peut encore les revoir une à une, depuis la première.
    poserLaCarte();
    fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
    expect(screen.getByText('Carte 1 sur 4')).toBeVisible();
    expect(carteRevelee()).toHaveFocus();
  });

  it('« Tout dévoiler » reste proposé pendant la révélation, à côté de « Résumé »', async () => {
    await ouvrir();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    finirEffet();
    fireEvent.click(pile());
    poserLaCarte();
    fireEvent.click(carteRevelee());
    expect(screen.getByText('Carte 2 sur 4')).toBeVisible();
    // « Résumé › » garde sa place et son rôle dans l'en-tête ; « Tout dévoiler » est sous la carte.
    expect(screen.getByRole('button', { name: 'Résumé' }).closest('header')).toHaveClass(
      'scelle__entete',
    );
    expect(toutDevoiler().closest('.revelation__pied')).not.toBeNull();
    poserLaCarte();
    fireEvent.click(toutDevoiler());
    expect(document.querySelector('main')).toHaveClass('scelle--resume');
    expect(document.querySelectorAll('.resume__carte')).toHaveLength(4);
    expect(screen.getByRole('heading', { name: 'Les 4 cartes du booster' })).toHaveFocus();
    expect(
      screen.getByText('Les 4 cartes du booster sont dévoilées : résumé du booster.'),
    ).toBeInTheDocument();
    // « Résumé › » mène au même écran.
    poserLaCarte();
    fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
    fireEvent.click(screen.getByRole('button', { name: 'Résumé' }));
    expect(document.querySelector('main')).toHaveClass('scelle--resume');
    expect(screen.getByText('Résumé du booster.')).toBeInTheDocument();
  });

  it('« Tout dévoiler » compte le booster comme après sa dernière carte : même état, même bilan', async () => {
    const { store } = await ouvrir();
    vi.useFakeTimers();
    const lot = () => JSON.stringify(store.pools.get('lot-1'));
    const lotAuDepart = lot();
    const hasard = vi.spyOn(Math, 'random');

    /** Ouvre les 6 boosters ; rend ce que l'écran a montré et retenu à chaque étape. */
    const toutOuvrir = (versLeResume: () => void) => {
      const etapes: unknown[] = [];
      for (let i = 1; i <= 6; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
        finirEffet();
        versLeResume();
        etapes.push({
          titre: screen.getByRole('heading', { level: 1 }).textContent,
          fil: document.querySelector('.scelle__barres')?.getAttribute('aria-label'),
          cartes: cartesDuResume(),
          legende: screen.getByRole('list', { name: 'Raretés du booster' }).textContent,
          ouverts: [...openedBoosters('lot-1')],
          suivant: document.querySelector('.resume__suivant')?.textContent,
        });
        poserLaCarte();
        fireEvent.click(screen.getByRole('button', { name: /^(Booster \d sur 6|Voir le bilan)$/ }));
      }
      return {
        etapes,
        bilan: screen.getByRole('region', { name: 'Bilan du scellé' }).innerHTML,
        ouverts: [...openedBoosters('lot-1')],
      };
    };

    // Carte par carte, jusqu'à la dernière.
    const uneAUne = toutOuvrir(() => {
      fireEvent.click(pile());
      for (let n = 1; n <= 4; n += 1) {
        poserLaCarte();
        fireEvent.click(carteRevelee());
      }
    });
    expect(uneAUne.ouverts).toEqual([0, 1, 2, 3, 4, 5]);
    // La même ouverture, rejouée avec « Tout dévoiler » : sous la pile, ou après deux cartes.
    fireEvent.click(screen.getByRole('button', { name: 'Rejouer la même ouverture' }));
    let booster = 0;
    const dUnCoup = toutOuvrir(() => {
      booster += 1;
      if (booster % 2 === 0) {
        fireEvent.click(pile());
        poserLaCarte();
        fireEvent.click(carteRevelee());
      }
      poserLaCarte();
      fireEvent.click(toutDevoiler());
    });

    // Les mêmes cartes dans le même ordre, le même fil d'Ariane, les mêmes boosters ouverts
    // après chacun, et le même bilan.
    expect(dUnCoup.etapes).toEqual(uneAUne.etapes);
    expect(dUnCoup.ouverts).toEqual(uneAUne.ouverts);
    expect(dUnCoup.bilan).toBe(uneAUne.bilan);
    // Rien n'est tiré au sort à ce moment-là (tout vient de la graine), et le lot enregistré
    // n'a pas changé.
    expect(hasard).not.toHaveBeenCalled();
    expect(lot()).toBe(lotAuDepart);
    hasard.mockRestore();
  });

  it('termine par le bilan du scellé : cartes, lot, rares, couleurs et suites', async () => {
    const { pools } = await ouvrir();
    vi.useFakeTimers();
    for (let i = 1; i <= 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
      finirEffet();
      passerAuSuivant();
    }
    vi.useRealTimers();
    expect(screen.getByRole('heading', { name: 'Ton scellé est prêt' })).toBeVisible();
    const bilan = screen.getByRole('region', { name: 'Bilan du scellé' });
    expect(
      within(bilan).getByText(
        '24 cartes de 6 boosters · enregistrées dans le lot « Scellé simulé du 21/12 »',
      ),
    ).toHaveFocus();
    expect(within(bilan).getByText('Simulation approximative')).toBeVisible();
    expect(within(bilan).getByRole('link', { name: /Source des taux/ })).toHaveAttribute(
      'href',
      SOURCE,
    );
    // Une rare ou une mythique par booster, mythiques d'abord.
    expect(within(bilan).getByRole('heading', { name: 'Tes rares et mythiques' })).toBeVisible();
    const rares = [...document.querySelectorAll('.bilan__rare')];
    expect(rares).toHaveLength(6);
    const paliers = rares.map((r) => r.getAttribute('data-palier'));
    expect(paliers.indexOf('rare')).toBeGreaterThan(paliers.lastIndexOf('mythique'));
    expect(within(bilan).getByRole('heading', { name: 'Couleurs' })).toBeVisible();
    // Les decks proposés du bilan viennent des seules cartes de ce scellé.
    expect(within(bilan).getByRole('link', { name: /Decks proposés/ })).toHaveAttribute(
      'href',
      '/extensions/tst/decks/propositions?lot=lot-1',
    );
    expect(within(bilan).getByRole('link', { name: 'Voir le lot' })).toHaveAttribute(
      'href',
      '/extensions/tst/mes-cartes/lot-1',
    );
    // Le bandeau : l'illustration du premier sachet, avec son artiste et son copyright.
    expect(bilan.querySelector('.bilan__image')).toHaveAttribute(
      'src',
      expect.stringContaining('art_crop'),
    );
    expect(within(bilan).getByText(/^Illustration : Artiste \d+ · /)).toBeVisible();

    // Toucher une rare ouvre sa fiche.
    fireEvent.click(rares[0]?.querySelector('button') ?? bilan);
    expect(screen.getByRole('dialog')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    // Rejouer la même ouverture : aucun nouveau lot, le carrousel reprend au début, avec le
    // même plan (la signature pour le premier booster).
    fireEvent.click(within(bilan).getByRole('button', { name: 'Rejouer la même ouverture' }));
    expect(screen.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(boosterActif()).toHaveAccessibleName('Sachet 1 sur 6');
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toHaveFocus();
    expect(await pools.list()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(scene()).toHaveAttribute('data-effet', 'cinq-couleurs');
  });

  it('commence une nouvelle ouverture depuis le bilan : un nouveau lot', async () => {
    const { pools, router } = await ouvrir();
    vi.useFakeTimers();
    for (let i = 1; i <= 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
      finirEffet();
      passerAuSuivant();
    }
    vi.useRealTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle ouverture' }));
    expect(await screen.findByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/extensions/tst/scelle/lot-2');
    expect((await pools.list()).map((p) => p.name).sort()).toEqual([
      'Scellé simulé du 21/12',
      'Scellé simulé du 21/12 (2)',
    ]);
  });

  it('montre le bilan en revenant sur un scellé dont les boosters sont tous ouverts', async () => {
    const { unmount, services } = await ouvrir();
    vi.useFakeTimers();
    for (let i = 1; i <= 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
      finirEffet();
      passerAuSuivant();
    }
    unmount();
    vi.useRealTimers();
    renderRoute('/extensions/tst/scelle/lot-1', services);
    expect(await screen.findByRole('heading', { name: 'Ton scellé est prêt' })).toBeVisible();
  });

  it('garde les boosters ouverts le temps de la visite', async () => {
    const { unmount, services } = await ouvrir();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    finirEffet();
    unmount();
    vi.useRealTimers();
    renderRoute('/extensions/tst/scelle/lot-1', services);
    expect(await screen.findByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
    expect(boosterActif()).toHaveAccessibleName('Sachet 2 sur 6');
  });

  it('ouvre avec l’effet du geste tracé sur le sachet, sans tourner le carrousel', async () => {
    await ouvrir();
    vi.useFakeTimers();
    // Le long du haut : tirer ou couper, au hasard.
    tracer([
      [10, 20],
      [80, 22],
      [150, 24],
      [190, 22],
    ]);
    expect(['tirer', 'couper']).toContain(scene()?.getAttribute('data-effet'));
    expect(boosterActif()).toHaveAccessibleName('Sachet 1 sur 6');
    finirEffet();
    passerAuSuivant();

    // En travers, plus bas : arracher.
    tracer([
      [10, 200],
      [100, 210],
      [190, 220],
    ]);
    expect(scene()).toHaveAttribute('data-effet', 'arracher');
    expect(document.querySelectorAll('.fx-morceau')).toHaveLength(8);
    finirEffet();
    passerAuSuivant();

    // De bas en haut : la dématérialisation ; tiré vers le bas : la fronde.
    tracer([
      [100, 280],
      [100, 150],
      [100, 60],
    ]);
    expect(scene()).toHaveAttribute('data-effet', 'dematerialisation');
    finirEffet();
    passerAuSuivant();
    tracer([
      [100, 100],
      [100, 200],
    ]);
    expect(scene()).toHaveAttribute('data-effet', 'fronde');
  });

  it('ouvre au toucher avec l’effet prévu par le plan du scellé', async () => {
    await ouvrir();
    vi.useFakeTimers();
    tracer([[100, 150]]);
    expect(scene()).toHaveAttribute('data-effet', 'cinq-couleurs');
  });

  it('remplit l’anneau tant qu’on appuie : lâché trop tôt, il se vide ; plein, le booster s’ouvre', async () => {
    await ouvrir();
    vi.useFakeTimers();
    const zone = zoneDesGestes();
    fireEvent.pointerDown(zone, { pointerId: 3, button: 0, clientX: 100, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(CHARGE_SHOW_MS + 300);
    });
    expect(zone).toHaveClass('geste--charge');
    fireEvent.pointerUp(zone, { pointerId: 3, clientX: 100, clientY: 200 });
    expect(zone).not.toHaveClass('geste--charge');
    expect(scene()).toBeNull();

    fireEvent.pointerDown(zone, { pointerId: 4, button: 0, clientX: 100, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(CHARGE_FULL_MS);
    });
    expect(scene()).toHaveAttribute('data-effet', 'charge');
    expect(scene()).toHaveClass('ouverture--chargee');
  });

  it('brise le sceau de cire en trois touchers', async () => {
    // Une graine dont le premier booster porte un sceau (le tout premier booster de l'extension
    // n'en a jamais : l'extension a déjà été ouverte sur cet appareil).
    markBoosterOpened('tst');
    const seed = Array.from({ length: 300 }, (_, i) => `sceau-${String(i)}`).find(
      (g) => sealedPlan(g, 'cinq-couleurs', { firstEver: false })[0]?.seal === true,
    );
    if (seed === undefined) throw new Error('aucune graine avec un sceau');
    await ouvrir({ seed });
    vi.useFakeTimers();
    expect(boosterActif().querySelector('.sachet__sceau')).toBeInTheDocument();
    expect(screen.getByText(/touche-le trois fois pour le briser/)).toBeVisible();

    tracer([[100, 150]]);
    expect(scene()).toBeNull();
    expect(screen.getByText('Le sceau se fissure : 1 toucher sur 3.')).toBeInTheDocument();
    expect(document.querySelectorAll('.sachet__sceau-point--allume')).toHaveLength(1);
    expect(document.querySelectorAll('.sachet__sceau-fissure')).toHaveLength(1);
    tracer([[100, 150]]);
    expect(document.querySelectorAll('.sachet__sceau-fissure')).toHaveLength(2);
    tracer([[100, 150]]);
    expect(scene()).toHaveAttribute('data-effet', 'sceau');
    expect(document.querySelectorAll('.fx-cire__morceau')).toHaveLength(6);
  });

  it('montre le guide des gestes au premier scellé, une seule fois', async () => {
    const { unmount, services } = await ouvrir();
    const guide = screen.getByRole('region', { name: 'Comment ouvrir un booster' });
    expect(guide).toHaveTextContent('1.Glisse le long du haut du booster pour l’ouvrir.');
    expect(guide).toHaveTextContent('2.Ou arrache-le : trace un trait en travers.');
    expect(guide).toHaveTextContent('Ou touche-le : il s’ouvre tout seul.');
    // Les tracés lumineux sur le sachet du milieu.
    expect(boosterActif().querySelectorAll('.geste__trace')).toHaveLength(2);

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(screen.queryByRole('region', { name: 'Comment ouvrir un booster' })).toBeNull();
    expect(hasSeenGestureGuide()).toBe(true);
    unmount();
    vi.useRealTimers();
    renderRoute('/extensions/tst/scelle/lot-1', services);
    await screen.findByRole('heading', { name: 'Booster 1 sur 6' });
    expect(screen.queryByRole('region', { name: 'Comment ouvrir un booster' })).toBeNull();
    expect(document.querySelector('.geste__trace')).toBeNull();
  });

  it('n’affiche plus le guide une fois qu’il a servi', async () => {
    markGestureGuideSeen();
    await ouvrir();
    expect(screen.queryByRole('region', { name: 'Comment ouvrir un booster' })).toBeNull();
  });

  it('ouvre en fondu quand on réduit les animations', async () => {
    setAppearance({ motion: 'reduites' });
    await ouvrir();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(scene()).toHaveClass('ouverture--fondu');
    expect(scene()).not.toHaveClass('ouverture--cinq-couleurs');
    expect(document.querySelector('.ouverture__fx')).toBeNull();
    finirEffet(FADE_EFFECT_MS);
    expect(pile()).toBeVisible();
    expect(document.querySelector('main')).toHaveClass('scelle--fondu');
  });

  it('passe en fondus quand on réduit les animations', async () => {
    setAppearance({ motion: 'reduites' });
    await ouvrir();
    expect(document.querySelector('.carrousel')).toHaveClass('carrousel--fondu');
    expect(document.querySelector('.sachet--anime')).toBeNull();
  });

  it('fait pencher le sachet vers la souris, sur ordinateur', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('hover: hover'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    await ouvrir();
    const scene = screen.getByRole('region', { name: 'Les boosters du scellé' });
    const sachet = boosterActif().querySelector('.sachet');
    if (!(sachet instanceof HTMLElement)) throw new Error('sachet absent');
    sachet.getBoundingClientRect = () => new DOMRect(0, 0, 200, 300);
    fireEvent.pointerMove(scene, { pointerType: 'mouse', clientX: 200, clientY: 0 });
    expect(scene.style.getPropertyValue('--incl-y')).toBe('14deg');
    expect(scene.style.getPropertyValue('--incl-x')).toBe('14deg');
    fireEvent.pointerLeave(scene);
    expect(scene.style.getPropertyValue('--incl-y')).toBe('0deg');
  });

  it('propose d’activer l’inclinaison une seule fois sur iPhone', async () => {
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    telephone();
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission });
    const { user, unmount, services } = await ouvrir();
    await user.click(screen.getByRole('button', { name: 'Activer l’inclinaison' }));
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Activer l’inclinaison' })).not.toBeInTheDocument();
    unmount();
    renderRoute('/extensions/tst/scelle/lot-1', services);
    await screen.findByRole('heading', { name: 'Booster 1 sur 6' });
    expect(screen.queryByRole('button', { name: 'Activer l’inclinaison' })).not.toBeInTheDocument();
  });

  it('ne montre pas la bulle pour un seul à-coup du téléphone', async () => {
    telephone();
    vi.stubGlobal('DeviceOrientationEvent', function DeviceOrientationEvent() {
      return undefined;
    });
    await ouvrir();
    await act(() => Promise.resolve());
    act(() => {
      // Posé un peu sèchement : plusieurs mesures fortes d'affilée, sans retombée.
      for (const t of [100, 116, 133, 150]) {
        const event = new Event('devicemotion');
        Object.defineProperties(event, {
          timeStamp: { value: t },
          acceleration: { value: { x: 20, y: 0, z: 0 } },
          accelerationIncludingGravity: { value: null },
        });
        window.dispatchEvent(event);
      }
    });
    expect(screen.queryByText('Secoue-le pour l’ouvrir !')).not.toBeInTheDocument();
  });

  it('montre « Secoue-le pour l’ouvrir ! » quand on agite fort le téléphone', async () => {
    telephone();
    vi.stubGlobal('DeviceOrientationEvent', function DeviceOrientationEvent() {
      return undefined;
    });
    await ouvrir();
    // Les capteurs sont écoutés une fois l'écran affiché.
    await act(() => Promise.resolve());
    vi.useFakeTimers();
    const mesure = (t: number, x: number) => {
      const event = new Event('devicemotion');
      Object.defineProperties(event, {
        timeStamp: { value: t },
        acceleration: { value: { x, y: 0, z: 0 } },
        accelerationIncludingGravity: { value: null },
      });
      window.dispatchEvent(event);
    };
    // Une secousse : une mesure forte, puis la force retombe (un aller-retour du téléphone).
    const secousse = (t: number) => {
      mesure(t, 20);
      mesure(t + 50, 1);
    };
    act(() => {
      secousse(100);
      secousse(300);
      secousse(500);
    });
    expect(screen.getByText('Secoue-le pour l’ouvrir !')).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByText('Secoue-le pour l’ouvrir !')).not.toBeInTheDocument();

    // Secoué encore pendant que la bulle est là : le booster s'ouvre.
    act(() => {
      secousse(4000);
      secousse(4200);
      secousse(4400);
    });
    expect(screen.getByText('Secoue-le pour l’ouvrir !')).toBeVisible();
    act(() => {
      secousse(4600);
      secousse(4800);
      secousse(5000);
    });
    expect(document.querySelector('.ouverture')).toHaveAttribute('data-effet', 'secouer');
    expect(screen.queryByText('Secoue-le pour l’ouvrir !')).not.toBeInTheDocument();
  });

  it('dit quand le lot n’existe plus', async () => {
    const { services } = preparer();
    renderRoute('/extensions/tst/scelle/lot-inconnu', services);
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce lot n’existe plus');
    expect(screen.getByRole('link', { name: 'Retour à Mes cartes' })).toHaveAttribute(
      'href',
      '/extensions/tst/mes-cartes',
    );
  });

  it('dit quand les boosters rouverts ne redonnent plus les cartes du lot', async () => {
    const { services, sealed, pools } = preparer();
    const started = await sealed.start('tst');
    if (started.kind !== 'started') throw new Error('scellé non commencé');
    forgetSealedSessions();
    // Une carte ajoutée à la main au lot : ses boosters ne sont plus ceux de la graine.
    await pools.add(started.poolId, started.pool.cards[0]?.cardId ?? '', 1);
    renderRoute(`/extensions/tst/scelle/${started.poolId}`, services);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ces boosters ne peuvent plus être rouverts à l’identique',
    );
    expect(screen.getByRole('link', { name: 'Retour au lot' })).toBeVisible();
  });

  it('dit quand un lot de vraies cartes n’a pas de boosters à rouvrir', async () => {
    const { services, pools } = preparer();
    const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
    renderRoute(`/extensions/tst/scelle/${lot.id}`, services);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce lot n’a pas été ouvert par l’appli',
    );
  });
});
