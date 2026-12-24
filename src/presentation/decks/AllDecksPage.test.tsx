import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createDeckUseCases } from '../../application/decks/decks';
import type { Deck } from '../../domain/deck/deck';
import { makeCard, makeSet } from '../../test/fixtures';
import { MemoryDeckStore } from '../../test/memory-deck-store';
import { sequentialIds } from '../../test/memory-pool-store';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { decksByDate, groupDecksBySet } from './AllDecksPage';
import { createDecksStore } from './decks-store';

const deck = (id: string, set: string, day: number): Deck => ({
  schemaVersion: 2,
  id,
  name: `Deck ${id}`,
  set,
  poolIds: [],
  createdAt: new Date(2026, 11, day),
  updatedAt: new Date(2026, 11, day),
  cards: [{ cardId: 'c1', qty: 23 }],
  gathered: [],
  gatheredBasics: [],
});

function services() {
  return makeServices({
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
  });
}

/** Cartes rares fictives : une illustration et un artiste chacune, une couleur par extension. */
const cartes = (set: string, color: 'R' | 'U') =>
  Array.from({ length: 6 }, (_, i) =>
    makeCard({
      id: `${set}-${String(i)}`,
      set,
      collectorNumber: String(i + 1),
      name: `Carte ${set} ${String(i)}`,
      rarity: 'rare',
      colors: [color],
      cmc: i + 1,
      artist: `Peintre ${set} ${String(i)}`,
      illustrationId: `art-${set}-${String(i)}`,
      images: {
        small: `https://cards.example.test/small/${set}-${String(i)}.jpg`,
        normal: `https://cards.example.test/normal/${set}-${String(i)}.jpg`,
        artCrop: `https://cards.example.test/art_crop/${set}-${String(i)}.jpg`,
      },
    }),
  );
const CARTES: Record<string, ReturnType<typeof cartes>> = {
  tst: cartes('tst', 'R'),
  bbb: cartes('bbb', 'U'),
};

/** Trois decks gardés à des dates différentes : Braise (12/12), Brume (13/12), Cendre (14/12). */
async function avecTroisDecks(adresse = '/decks') {
  let jour = 11;
  const s = makeServices({
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [
          makeSet({ code: 'tst', name: 'Terres de Test' }),
          makeSet({ code: 'bbb', name: 'Brumes de Test' }),
        ],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
    cardsStore: createCardsStore((code) =>
      Promise.resolve({ cards: CARTES[code] ?? [], fetchedAt: new Date(), source: 'cache' }),
    ),
    decksStore: createDecksStore(
      createDeckUseCases({
        store: new MemoryDeckStore(),
        clock: { now: () => new Date(2026, 11, (jour += 1), 10) },
        ids: sequentialIds('deck'),
      }),
    ),
  });
  const create = s.decksStore.getState().create;
  await create({ set: 'tst', name: 'Braise', poolIds: [], cards: [{ cardId: 'tst-0', qty: 2 }] });
  await create({ set: 'bbb', name: 'Brume', poolIds: [], cards: [{ cardId: 'bbb-1', qty: 1 }] });
  await create({ set: 'tst', name: 'Cendre', poolIds: [], cards: [{ cardId: 'tst-2', qty: 3 }] });
  return { ...renderRoute(adresse, s), user: userEvent.setup() };
}

describe('tous les decks gardés', () => {
  it('liste les decks à plat, du plus récent au plus ancien', () => {
    const decks = [deck('a', 'tst', 1), deck('b', 'bbb', 3), deck('c', 'tst', 2)];
    expect(decksByDate(decks).map((d) => d.id)).toEqual(['b', 'c', 'a']);
    // La liste d'origine n'est pas modifiée.
    expect(decks.map((d) => d.id)).toEqual(['a', 'b', 'c']);
  });

  it('a le même bandeau que Mes cartes : pictogramme, surtitre, bande et crédit de ses extensions', async () => {
    await avecTroisDecks();
    const titre = await screen.findByRole('heading', { name: 'Decks' });
    const bandeau = titre.closest('header');
    if (!bandeau) throw new Error('bandeau absent');
    expect(bandeau).toHaveClass('bandeau', 'bandeau--reunion');
    expect(within(bandeau).getByText('3 decks gardés · 2 extensions')).toBeVisible();
    expect(bandeau.querySelector('.bandeau__surtitre .bandeau__symbole svg')).not.toBeNull();
    // La bande : les illustrations des extensions qui ont un deck gardé, à tour de rôle (celle
    // du deck le plus récent d'abord), et leur crédit.
    await within(bandeau).findByText(/Illustrations de tes decks · ™ & © Wizards of the Coast/);
    const sources = [...bandeau.querySelectorAll('.bandeau__piste img')].map(
      (i) => i.getAttribute('src') ?? '',
    );
    expect(sources.length).toBeGreaterThan(0);
    expect(
      sources.map((src) => (src.includes('/art_crop/tst-') ? 'tst' : 'bbb')).slice(0, 4),
    ).toEqual(['tst', 'bbb', 'tst', 'bbb']);
    expect(sources.every((src) => src.includes('/art_crop/'))).toBe(true);
    // Deux extensions : quatre illustrations chacune.
    expect(within(bandeau).getByRole('button', { name: '+ 8 artistes' })).toBeVisible();
  });

  it('passe de « Par extension » à « Tous mes decks », le choix gardé dans l’adresse', async () => {
    const { user, router } = await avecTroisDecks();
    const groupe = await screen.findByRole('group', { name: 'Affichage' });
    const parExtension = within(groupe).getByRole('button', { name: 'Par extension' });
    const tous = within(groupe).getByRole('button', { name: 'Tous mes decks' });
    expect(groupe).toHaveClass('extension-onglets');
    expect(parExtension).toHaveAttribute('aria-pressed', 'true');
    expect(tous).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('3 decks · gardés depuis tes lots et tes scellés')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Terres de Test' })).toBeVisible();

    await user.click(tous);
    expect(tous).toHaveAttribute('aria-pressed', 'true');
    expect(parExtension).toHaveAttribute('aria-pressed', 'false');
    expect(router.state.location.search).toBe('?vue=tous');
    expect(screen.queryByRole('region', { name: 'Terres de Test' })).not.toBeInTheDocument();
    // Tous les decks à plat, du plus récent au plus ancien.
    const liens = screen.getAllByRole('link', { name: /^(Braise|Brume|Cendre)/ });
    expect(liens.map((l) => l.querySelector('.collection__lot-name')?.textContent)).toEqual([
      'Cendre',
      'Brume',
      'Braise',
    ]);

    await user.click(parExtension);
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('region', { name: 'Terres de Test' })).toBeVisible();
  });

  it('montre chaque deck de la liste à plat avec son extension, ses couleurs, sa courbe et sa date', async () => {
    // L'adresse garde la vue : on arrive directement sur « Tous mes decks ».
    await avecTroisDecks('/decks?vue=tous');
    const cendre = await screen.findByRole('link', { name: /^Cendre/ });
    expect(screen.getByRole('button', { name: 'Tous mes decks' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(cendre).toHaveAttribute('href', expect.stringMatching(/^\/extensions\/tst\/decks\/./));
    expect(within(cendre).getByText('Terres de Test')).toBeVisible();
    expect(
      await within(cendre).findByText('3 cartes hors terrains de base · gardé le 14/12/2026'),
    ).toBeVisible();
    // Ses couleurs (dites aux lecteurs d'écran) et sa courbe de mana.
    expect(await within(cendre).findByText('rouge')).toBeInTheDocument();
    expect(within(cendre).getByRole('img')).toHaveClass('mana-curve');

    const brume = screen.getByRole('link', { name: /^Brume/ });
    expect(within(brume).getByText('Brumes de Test')).toBeVisible();
    expect(await within(brume).findByText('bleu')).toBeInTheDocument();
    expect(within(brume).getByText(/gardé le 13\/12\/2026/)).toBeVisible();
  });

  it('met une poubelle au bout de chaque deck ; « Annuler » le remet exactement', async () => {
    const { user, services: s, router } = await avecTroisDecks();
    const decks = () => s.decksStore.getState().decks;
    const terres = await screen.findByRole('region', { name: 'Terres de Test' });
    const cendre = within(terres).getByRole('link', { name: /^Cendre/ });
    // La ligne d'une tuile : pastilles et petite courbe, cartes et date, chevron, poubelle.
    expect(await within(cendre).findByRole('img', { name: /^Courbe de mana/ })).toHaveClass(
      'mana-curve--mini',
    );
    expect(cendre.querySelector('.ligne__chevron')).not.toBeNull();
    const poubelle = within(terres).getByRole('button', { name: 'Supprimer le deck « Cendre »' });
    expect(cendre.closest('li')?.lastElementChild).toBe(poubelle);
    expect(cendre).not.toContainElement(poubelle);
    expect(screen.getAllByRole('button', { name: /^Supprimer le deck « / })).toHaveLength(3);
    const avant = structuredClone(decks());

    await user.click(poubelle);
    expect(router.state.location.pathname).toBe('/decks');
    expect(decks().map((d) => d.name)).toEqual(['Brume', 'Braise']);
    expect(within(terres).queryByRole('link', { name: /^Cendre/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Deck « Cendre » supprimé');
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(decks()).toEqual(avant);
    expect(await within(terres).findByRole('link', { name: /^Cendre/ })).toHaveFocus();
  });

  it('supprime aussi depuis « Tous mes decks », et ferme le bandeau avec ×', async () => {
    const { user, services: s } = await avecTroisDecks('/decks?vue=tous');
    await user.click(await screen.findByRole('button', { name: 'Supprimer le deck « Brume »' }));
    expect(s.decksStore.getState().decks.map((d) => d.name)).toEqual(['Cendre', 'Braise']);
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    // Le focus passe au deck qui suivait, la suppression reste.
    expect(screen.getByRole('link', { name: /^Braise/ })).toHaveFocus();
    expect(s.decksStore.getState().decks.map((d) => d.name)).toEqual(['Cendre', 'Braise']);
  });

  it('ne propose pas de vues sans aucun deck gardé', async () => {
    renderRoute('/decks?vue=tous', services());
    expect(await screen.findByText(/Aucun deck gardé pour l'instant/)).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Affichage' })).not.toBeInTheDocument();
    // Le bandeau reste, sans illustration ni crédit.
    const bandeau = screen.getByRole('heading', { name: 'Decks' }).closest('header');
    expect(bandeau).toHaveClass('bandeau--reunion');
    expect(bandeau?.querySelector('.bandeau__credit')).toBeNull();
  });

  it('range les decks par extension, la plus récente d’abord', () => {
    const groups = groupDecksBySet([deck('a', 'tst', 1), deck('b', 'bbb', 3), deck('c', 'tst', 2)]);
    expect(groups.map((g) => [g.set, g.decks.map((d) => d.id)])).toEqual([
      ['bbb', ['b']],
      ['tst', ['c', 'a']],
    ]);
  });

  it('sans deck ni carte, mène tout droit aux extensions, avec le rappel', async () => {
    const user = userEvent.setup();
    renderRoute('/decks', services());
    expect(await screen.findByText(/Aucun deck gardé pour l'instant/)).toBeVisible();
    // L'en-tête garde la place entière du bandeau, sans fond : le titre de la page.
    const titre = screen.getByRole('heading', { level: 1, name: 'Decks' });
    expect(titre.closest('header')).toHaveClass('bandeau--onglet');
    expect(titre.closest('header')).not.toHaveClass('bandeau--court', 'bandeau--illustre');
    expect(document.querySelector('.bandeau__surtitre')).toHaveTextContent('Mes decks');
    // Aucun lot : pas de détour par un « Mes cartes » vide, le bouton dit où il mène.
    const bouton = await screen.findByRole('link', { name: 'Choisir une extension' });
    expect(bouton).toHaveAttribute('href', '/?pour=cartes');
    expect(screen.queryByRole('link', { name: 'Voir mes cartes' })).toBeNull();
    await user.click(bouton);
    expect(await screen.findByRole('heading', { level: 1, name: 'Extensions' })).toBeVisible();
    expect(
      screen.getByText(
        'Choisis d’abord l’extension de tes cartes : tu pourras ensuite les saisir par lots.',
      ),
    ).toBeVisible();
    // Les extensions de la liste mènent alors à leur onglet « Mes cartes ».
    expect(await screen.findByRole('link', { name: /Terres de Test/ })).toHaveAttribute(
      'href',
      '/extensions/tst/mes-cartes',
    );
  });

  it('sans deck mais avec des cartes, mène à Mes cartes, où chaque lot propose ses decks', async () => {
    const s = services();
    await s.collectionStore.getState().create('tst', 'Avant-première');
    renderRoute('/decks', s);
    expect(await screen.findByText(/Aucun deck gardé pour l'instant/)).toBeVisible();
    expect(await screen.findByRole('link', { name: 'Voir mes cartes' })).toHaveAttribute(
      'href',
      '/mes-cartes',
    );
    expect(screen.queryByRole('link', { name: 'Choisir une extension' })).toBeNull();
  });

  it('attend d’avoir lu les lots pour proposer son bouton', async () => {
    const s = services();
    // Les lots ne se lisent jamais : le bouton ne s'affiche pas, plutôt que de changer ensuite.
    s.collectionStore.setState({ status: 'loading', load: () => Promise.resolve() });
    renderRoute('/decks', s);
    expect(await screen.findByText(/Aucun deck gardé pour l'instant/)).toBeVisible();
    expect(document.querySelector('.onglet__action')).toBeNull();
  });

  it('garde son en-tête pendant le chargement et quand les decks ne se lisent pas', async () => {
    const s = services();
    s.decksStore.setState({ status: 'loading', load: () => Promise.resolve() });
    const { unmount } = renderRoute('/decks', s);
    expect(screen.getByRole('heading', { level: 1, name: 'Decks' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de tes decks…');
    unmount();
    const t = services();
    t.decksStore.setState({ status: 'error', load: () => Promise.resolve() });
    renderRoute('/decks', t);
    expect(screen.getByRole('heading', { level: 1, name: 'Decks' })).toBeVisible();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Impossible de lire tes decks enregistrés.',
    );
  });

  it('montre chaque extension et mène à ses decks', async () => {
    const s = services();
    await s.decksStore.getState().create({ set: 'tst', name: 'Braise', poolIds: [], cards: [] });
    await s.decksStore.getState().create({ set: 'bbb', name: 'Brume', poolIds: [], cards: [] });
    renderRoute('/decks', s);
    expect(await screen.findByText('2 decks gardés · 2 extensions')).toBeVisible();
    const tst = screen.getByRole('region', { name: 'Terres de Test' });
    expect(within(tst).getByRole('link', { name: /Terres de Test/ })).toHaveAttribute(
      'href',
      '/extensions/tst/decks',
    );
    expect(within(tst).getByRole('link', { name: /^Braise/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/extensions\/tst\/decks\/./),
    );
    // Une extension inconnue de la liste garde son code.
    expect(screen.getByRole('region', { name: 'BBB' })).toBeVisible();
  });
});
