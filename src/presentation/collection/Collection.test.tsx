import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnavailableSetError } from '../../application/cards/load-set-cards';
import { createPoolUseCases, type PoolUseCases } from '../../application/collection/pools';
import type { Card } from '../../domain/cards/card';
import { avancerHorloge } from '../../test/clock';
import { makeCard, makeSet } from '../../test/fixtures';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { createCollectionStore } from './collection-store';

const carte = (id: string, set: string, collectorNumber: string, name: string, extra = {}) =>
  makeCard({ id, set, collectorNumber, name, images: undefined, ...extra });
const CARTES: Record<string, Card[]> = {
  bbb: [
    carte('loup', 'bbb', '1', 'Loup des Brumes'),
    carte('druide', 'bbb', '13', 'Druide Sauvage'),
    carte('araignee', 'bbb', '20', 'Araignée', {
      layout: 'token',
      typeLine: 'Token Creature — Spider',
    }),
  ],
  aaa: [carte('golem', 'aaa', '2', 'Golem de Pierre')],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Largeur d'écran simulée : jsdom fait 1024 px de large, soit déjà un « grand écran ». */
function ecran(large: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: large && query.includes('min-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

async function setup(
  avecLots = true,
  adresse = '/mes-cartes',
  autresLots?: (pools: PoolUseCases) => Promise<void>,
) {
  let jour = 1;
  const pools = createPoolUseCases({
    store: new MemoryPoolStore(),
    clock: { now: () => new Date(2026, 11, (jour += 1)) },
    ids: sequentialIds(),
  });
  if (avecLots) {
    const scelle = await pools.create({ set: 'aaa', name: 'Scellé entre amis' });
    await pools.add(scelle.id, 'golem', 3);
    const avp = await pools.create({ set: 'bbb', name: 'Avant-première' });
    await pools.add(avp.id, 'loup', 2);
    await pools.add(avp.id, 'araignee', 1);
    const samedi = await pools.create({ set: 'bbb', name: 'Boosters du samedi' });
    await pools.add(samedi.id, 'druide', 1);
    await pools.add(samedi.id, 'loup', 1);
  }
  await autresLots?.(pools);
  const services = makeServices({
    collectionStore: createCollectionStore(pools),
    cardsStore: createCardsStore((code) =>
      code === 'plst'
        ? // Comme le cas d'usage : « The List » n'est pas proposée, rien n'est chargé.
          Promise.reject(new UnavailableSetError(code))
        : Promise.resolve({ cards: CARTES[code] ?? [], fetchedAt: new Date(), source: 'cache' }),
    ),
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [
          makeSet({ code: 'aaa', name: 'Aube des Cendres' }),
          makeSet({ code: 'bbb', name: 'Brumes de Test' }),
        ],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
  });
  await services.decksStore.getState().create({
    set: 'bbb',
    name: 'Deck gardé',
    poolIds: [],
    cards: [{ cardId: 'loup', qty: 1 }],
  });
  return { ...renderRoute(adresse, services), user: userEvent.setup() };
}

describe('Mes cartes : toute la collection', () => {
  it('invite à choisir une extension quand il n’y a encore aucune carte', async () => {
    await setup(false);
    expect(await screen.findByText(/Tu n'as encore saisi aucune carte/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Choisir une extension' })).toHaveAttribute(
      'href',
      '/?pour=cartes',
    );
  });

  it('garde, vide, l’en-tête des onglets à la place entière du bandeau, sans fond', async () => {
    const { user } = await setup(false);
    await screen.findByText(/Tu n'as encore saisi aucune carte/);
    // Le titre de la page, seul titre de niveau 1 ; ni illustration ni crédit.
    const titre = screen.getByRole('heading', { level: 1, name: 'Mes cartes' });
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([titre]);
    const entete = titre.closest('header');
    expect(entete).toHaveClass('bandeau--onglet');
    expect(entete).not.toHaveClass('bandeau--court', 'bandeau--illustre');
    expect(entete?.querySelector('.bandeau__surtitre')).toHaveTextContent('Ma collection');
    expect(entete?.querySelector('.bandeau__credit')).toBeNull();
    expect(entete?.querySelector('img')).toBeNull();
    // Ni vues ni recherche tant qu'il n'y a rien à montrer.
    expect(screen.queryByRole('group', { name: 'Affichage' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Recherche' })).toBeNull();
    // Le bouton mène aux extensions, avec le rappel.
    await user.click(screen.getByRole('link', { name: 'Choisir une extension' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Extensions' })).toBeVisible();
    expect(screen.getByText(/Choisis d’abord l’extension de tes cartes/)).toBeVisible();
  });

  it('a son en-tête dès le chargement des lots', () => {
    const services = makeServices();
    // Les lots ne finissent pas de se lire.
    services.collectionStore.setState({ status: 'loading', load: () => Promise.resolve() });
    renderRoute('/mes-cartes', services);
    expect(screen.getByRole('heading', { level: 1, name: 'Mes cartes' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de tes cartes…');
  });

  it('range les lots par extension, la dernière touchée ouverte d’abord', async () => {
    ecran(false);
    const { user } = await setup();
    expect(await screen.findByText('8 cartes · 3 lots · 2 extensions')).toBeVisible();

    // Téléphone : l'extension touchée en dernier est ouverte, les autres fermées.
    const brumes = await screen.findByRole('region', { name: 'Brumes de Test' });
    expect(within(brumes).getByRole('button', { name: /Brumes de Test/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // Le petit bandeau de l'extension : son code, ses cartes et ses lots.
    expect(within(brumes).getByText(/BBB · 5 cartes · 2 lots/)).toBeVisible();
    const avp = within(brumes).getByRole('link', { name: /Avant-première/ });
    expect(avp).toHaveAttribute('href', '/extensions/bbb/mes-cartes/lot-2');
    // Le jeton est compté à part.
    expect(await within(avp).findByText('2 cartes + 1 jeton')).toBeVisible();
    expect(within(brumes).getByRole('link', { name: 'Decks proposés · 1 gardé' })).toHaveAttribute(
      'href',
      '/extensions/bbb/decks/propositions',
    );

    const aube = screen.getByRole('region', { name: 'Aube des Cendres' });
    expect(within(aube).queryByRole('link', { name: /Scellé entre amis/ })).not.toBeInTheDocument();
    await user.click(within(aube).getByRole('button', { name: /Aube des Cendres/ }));
    expect(within(aube).getByRole('link', { name: /Scellé entre amis/ })).toBeVisible();

    expect(
      screen.getByRole('link', { name: /Ajouter des cartes d'une autre extension/ }),
    ).toHaveAttribute('href', '/?pour=cartes');
    expect(within(brumes).getByRole('link', { name: 'Galerie' })).toHaveClass('button-like');

    // Les decks proposés ouverts d'ici ramènent à toute la collection, pas à l'extension.
    await user.click(within(brumes).getByRole('link', { name: 'Decks proposés · 1 gardé' }));
    expect(await screen.findByRole('link', { name: '← Mes cartes' })).toHaveAttribute(
      'href',
      '/mes-cartes',
    );
  });

  it('cherche une carte, un lot ou une extension dans toute la collection', async () => {
    const { user } = await setup();
    await screen.findByRole('region', { name: 'Brumes de Test' });
    // La loupe du bandeau déplie la recherche.
    await user.click(screen.getByRole('button', { name: 'Recherche' }));
    const champ = screen.getByLabelText('Chercher dans ma collection');

    await user.type(champ, 'golem');
    expect(await screen.findByRole('region', { name: 'Aube des Cendres' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Brumes de Test' })).not.toBeInTheDocument();

    await user.clear(champ);
    await user.type(champ, 'samedi');
    expect(screen.getByRole('region', { name: 'Brumes de Test' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Aube des Cendres' })).not.toBeInTheDocument();

    await user.clear(champ);
    await user.type(champ, 'zzz');
    expect(
      screen.getByText(/Aucune extension, aucun lot ni aucune carte ne correspond/),
    ).toBeVisible();
  });

  it('met le focus dans la recherche que la loupe déplie, et le rend à la loupe en la repliant', async () => {
    const { user } = await setup();
    await screen.findByRole('region', { name: 'Brumes de Test' });
    const loupe = screen.getByRole('button', { name: 'Recherche' });
    expect(loupe).toHaveAttribute('aria-expanded', 'false');

    // Le champ a le focus dès le clic : on tape sans le toucher.
    await user.click(loupe);
    const champ = screen.getByRole('searchbox', { name: 'Chercher dans ma collection' });
    expect(champ).toHaveFocus();
    expect(loupe).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('golem');
    expect(champ).toHaveValue('golem');
    expect(screen.queryByRole('region', { name: 'Brumes de Test' })).not.toBeInTheDocument();

    // Une recherche en cours garde le champ : la loupe y ramène le focus, sans rien replier.
    await user.click(screen.getByRole('button', { name: 'Toutes mes cartes' }));
    expect(champ).not.toHaveFocus();
    await user.click(loupe);
    expect(champ).toHaveFocus();
    expect(champ).toHaveValue('golem');

    // Échap vide d'abord la recherche, puis la replie : le focus revient à la loupe.
    await user.keyboard('{Escape}');
    expect(champ).toHaveValue('');
    expect(champ).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe).toHaveFocus();
    expect(loupe).toHaveAttribute('aria-expanded', 'false');

    // La loupe la rouvre puis la replie de même.
    await user.click(loupe);
    expect(screen.getByRole('searchbox', { name: 'Chercher dans ma collection' })).toHaveFocus();
    await user.click(loupe);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe).toHaveFocus();
  });

  it('montre toutes les cartes en tuiles, avec leur fiche', async () => {
    const { user } = await setup();
    await user.click(await screen.findByRole('button', { name: 'Toutes mes cartes' }));
    expect(screen.getByRole('button', { name: 'Toutes mes cartes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Le loup est dans deux lots : 3 exemplaires en tout.
    expect(
      await screen.findByRole('button', { name: 'Loup des Brumes, 3 exemplaires : voir la fiche' }),
    ).toBeVisible();
    expect(screen.getByText('BBB 1 · 2 lots')).toBeVisible();
    expect(screen.getByText('4 cartes différentes, toutes extensions')).toBeVisible();

    await user.click(screen.getByRole('button', { name: /^Loup des Brumes/ }));
    expect(screen.getByRole('dialog', { name: 'Loup des Brumes' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Carte suivante/ }));
    expect(screen.getByRole('dialog', { name: 'Druide Sauvage' })).toBeVisible();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Recherche' }));
    await user.type(screen.getByLabelText('Chercher dans ma collection'), 'zzz');
    expect(screen.getByText('Aucune carte ne correspond.')).toBeVisible();
  });

  it('revient de la fiche complète sur « Toutes mes cartes », fiche rouverte', async () => {
    const { user } = await setup();
    await user.click(await screen.findByRole('button', { name: 'Toutes mes cartes' }));
    await user.click(await screen.findByRole('button', { name: /^Loup des Brumes/ }));
    await user.click(screen.getByRole('link', { name: 'Fiche complète' }));
    await user.click(await screen.findByRole('button', { name: '← Retour' }));

    expect(await screen.findByRole('dialog', { name: 'Loup des Brumes' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Toutes mes cartes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Fermée, la fiche laisse l'écran sur la même vue.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Toutes mes cartes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('garde la vue choisie dans l’adresse', async () => {
    const { user, router } = await setup();
    const groupe = await screen.findByRole('group', { name: 'Affichage' });
    expect(groupe).toHaveClass('extension-onglets');
    expect(within(groupe).getByRole('button', { name: 'Par extension' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(groupe).getByRole('button', { name: 'Toutes mes cartes' }));
    expect(router.state.location.search).toBe('?vue=toutes');
    // Ouvrir puis fermer une fiche ne change pas la vue gardée.
    await user.click(await screen.findByRole('button', { name: /^Loup des Brumes/ }));
    expect(router.state.location.search).toContain('vue=toutes');
    expect(router.state.location.search).toContain('carte=loup');
    await user.keyboard('{Escape}');
    expect(router.state.location.search).toBe('?vue=toutes');

    await user.click(within(groupe).getByRole('button', { name: 'Par extension' }));
    expect(router.state.location.search).toBe('');
    expect(await screen.findByRole('region', { name: 'Brumes de Test' })).toBeVisible();
  });

  it('rouvre « Toutes mes cartes » depuis une adresse qui la garde', async () => {
    await setup(true, '/mes-cartes?vue=toutes');
    expect(await screen.findByRole('button', { name: 'Toutes mes cartes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await screen.findByRole('button', { name: /^Loup des Brumes/ })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Brumes de Test' })).not.toBeInTheDocument();
  });

  it('a le bandeau d’une extension : pictogramme, surtitre, titre, loupe en haut à droite', async () => {
    await setup();
    const titre = await screen.findByRole('heading', { name: 'Mes cartes' });
    const bandeau = titre.closest('header');
    if (!bandeau) throw new Error('bandeau absent');
    expect(bandeau).toHaveClass('bandeau', 'bandeau--reunion');
    expect(titre).toHaveClass('bandeau__titre');
    const surtitre = within(bandeau).getByText('Ma collection · 2 extensions · 3 lots');
    expect(
      surtitre.closest('.bandeau__surtitre')?.querySelector('.bandeau__symbole svg'),
    ).not.toBeNull();
    // La loupe est dans la rangée du haut, comme les boutons d'une extension.
    const loupe = within(bandeau).getByRole('button', { name: 'Recherche' });
    expect(loupe).toHaveClass('bandeau__menu');
    expect(loupe.parentElement).toHaveClass('bandeau__haut');
    // Les cartes de test n'ont pas d'image : ni bande, ni crédit inventé.
    expect(bandeau.querySelector('.bandeau__piste')).toBeNull();
    expect(bandeau.querySelector('.bandeau__credit')).toBeNull();
  });

  it('ouvre toutes les extensions côte à côte sur grand écran', async () => {
    ecran(true);
    await setup();
    const aube = await screen.findByRole('region', { name: 'Aube des Cendres' });
    expect(within(aube).getByRole('link', { name: /Scellé entre amis/ })).toBeVisible();
    expect(
      within(aube).queryByRole('button', { name: /Aube des Cendres/ }),
    ).not.toBeInTheDocument();
  });

  describe('sous les lots d’une extension', () => {
    it('n’a que deux boutons sur ordinateur : « Decks proposés » et « + Nouveau lot »', async () => {
      ecran(true);
      await setup();
      const brumes = await screen.findByRole('region', { name: 'Brumes de Test' });
      const proposes = within(brumes).getByRole('link', { name: 'Decks proposés · 1 gardé' });
      const actions = proposes.parentElement;
      if (!actions) throw new Error('boutons absents');
      // Les deux boutons, à eux deux, prennent la largeur des lots (la feuille de style les y
      // étire) : rien d'autre ne partage leur rangée.
      expect(actions).toHaveClass('collection__actions');
      expect(
        within(actions)
          .getAllByRole('link')
          .map((l) => l.textContent),
      ).toEqual(['Decks proposés · 1 gardé', '+ Nouveau lot']);
      expect(actions.previousElementSibling).toHaveClass('collection__lots');
      // Une extension sans deck gardé ne l'annonce pas.
      const aube = screen.getByRole('region', { name: 'Aube des Cendres' });
      expect(within(aube).getByRole('link', { name: 'Decks proposés' })).toBeVisible();
    });

    it('crée un lot dans cette extension avec « + Nouveau lot »', async () => {
      ecran(true);
      const { user, router } = await setup();
      const aube = await screen.findByRole('region', { name: 'Aube des Cendres' });
      await user.click(within(aube).getByRole('link', { name: '+ Nouveau lot' }));
      expect(router.state.location.pathname).toBe('/extensions/aaa/mes-cartes');
      // On arrive le curseur dans le champ du nom : il n'y a plus qu'à taper.
      const section = await screen.findByRole('region', { name: 'Nouveau lot' });
      const champ = within(section).getByLabelText('Nom du lot');
      expect(champ).toHaveFocus();
      await user.keyboard('Boosters du dimanche{Enter}');
      expect(await screen.findByRole('heading', { name: 'Boosters du dimanche' })).toBeVisible();
      expect(router.state.location.pathname).toMatch(/^\/extensions\/aaa\/mes-cartes\/lot-\d+$/);
    });
  });

  it('garde les lots d’une extension qui n’est plus proposée : son nom, la raison, la poubelle', async () => {
    // Un lot créé dans « The List » avant que l'appli cesse de la proposer (elle n'est plus
    // dans la liste des extensions), et un autre importé avec deux cartes.
    ecran(false);
    const { user } = await setup(false, '/mes-cartes', async (pools) => {
      await pools.create({ set: 'plst', name: 'Lot vide' });
      const importe = await pools.create({ set: 'plst', name: 'Lot importé' });
      await pools.add(importe.id, 'inconnue', 2);
    });

    const extension = await screen.findByRole('region', { name: 'The List' });
    expect(screen.queryByText('PLST')).not.toBeInTheDocument();
    expect(extension).toHaveTextContent(
      '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici. Ses lots ne s’ouvrent plus : tu peux les supprimer ici.',
    );
    // Aucun écran de l'extension ne s'ouvrirait : ni lien sur les lots, ni raccourci.
    expect(within(extension).getByText('Lot importé')).toBeVisible();
    expect(within(extension).queryAllByRole('link')).toEqual([]);

    // Les lots se suppriment toujours, et « Annuler » les remet.
    await user.click(
      within(extension).getByRole('button', { name: 'Supprimer le lot « Lot vide »' }),
    );
    expect(within(extension).queryByText('Lot vide')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(await within(extension).findByText('Lot vide')).toBeVisible();
  });

  describe('poubelle d’un lot', () => {
    it('met une poubelle au bout de chaque lot, sur ordinateur comme sur téléphone', async () => {
      for (const large of [true, false]) {
        ecran(large);
        const { unmount } = await setup();
        const brumes = await screen.findByRole('region', { name: 'Brumes de Test' });
        const avp = within(brumes).getByRole('link', { name: /Avant-première/ });
        // La ligne dit le nombre de cartes et la date, puis le chevron.
        expect(await within(avp).findByText('2 cartes + 1 jeton')).toBeVisible();
        expect(avp).toHaveTextContent(/· créé le \d\d\/12\/2026/);
        expect(avp.querySelector('.ligne__chevron')).not.toBeNull();
        const ligne = avp.closest('li');
        const poubelle = within(brumes).getByRole('button', {
          name: 'Supprimer le lot « Avant-première »',
        });
        expect(ligne?.lastElementChild).toBe(poubelle);
        expect(avp).not.toContainElement(poubelle);
        expect(within(brumes).getAllByRole('button', { name: /^Supprimer le lot/ })).toHaveLength(
          2,
        );
        unmount();
      }
    });

    it('supprime le lot sans l’ouvrir, puis « Annuler » le remet avec ses decks gardés', async () => {
      ecran(true);
      const { user, router, services } = await setup();
      // Un deck gardé construit avec ce lot : la suppression puis la remise n'y touchent pas.
      const deck = await services.decksStore.getState().create({
        set: 'bbb',
        name: 'Deck du lot',
        poolIds: ['lot-2'],
        cards: [{ cardId: 'loup', qty: 2 }],
      });
      const lots = () => services.collectionStore.getState().pools;
      const avant = structuredClone(lots());
      const decksAvant = structuredClone(services.decksStore.getState().decks);
      const brumes = await screen.findByRole('region', { name: 'Brumes de Test' });

      await user.click(
        within(brumes).getByRole('button', { name: 'Supprimer le lot « Avant-première »' }),
      );
      expect(router.state.location.pathname).toBe('/mes-cartes');
      expect(within(brumes).queryByRole('link', { name: /Avant-première/ })).toBeNull();
      expect(lots().map((p) => p.id)).toEqual(['lot-3', 'lot-1']);
      expect(screen.getByText('5 cartes · 2 lots · 2 extensions')).toBeVisible();
      // Le bandeau compte les cartes à jouer du lot, jeton compris dans le total du lot.
      expect(screen.getByRole('status')).toHaveTextContent(
        'Lot « Avant-première » supprimé (3 cartes)',
      );
      expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
      expect(services.decksStore.getState().decks).toEqual(decksAvant);

      await user.keyboard('{Enter}');
      // Exactement comme avant : identifiants, cartes, dates, ordre ; les decks aussi.
      expect(lots()).toEqual(avant);
      expect(services.decksStore.getState().decks).toEqual(decksAvant);
      expect(services.decksStore.getState().decks.find((d) => d.id === deck.id)?.poolIds).toEqual([
        'lot-2',
      ]);
      const remis = await within(brumes).findByRole('link', { name: /Avant-première/ });
      expect(remis).toHaveAttribute('href', '/extensions/bbb/mes-cartes/lot-2');
      expect(remis).toHaveFocus();
      expect(screen.getByText('8 cartes · 3 lots · 2 extensions')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    });

    it('propose encore « Annuler » quand le dernier lot vient d’être supprimé', async () => {
      ecran(true);
      const { user, services } = await setup();
      const supprimer = async (nom: string) => {
        await user.click(
          await screen.findByRole('button', { name: `Supprimer le lot « ${nom} »` }),
        );
      };
      await screen.findByRole('button', { name: 'Supprimer le lot « Scellé entre amis »' });
      const avant = structuredClone(services.collectionStore.getState().pools);
      expect(avant).toHaveLength(3);
      await supprimer('Scellé entre amis');
      // Entre deux poubelles, le temps passe : ce ne sont pas des doubles clics.
      const retablir = avancerHorloge(1000);
      await supprimer('Avant-première');
      avancerHorloge(1000);
      await supprimer('Boosters du samedi');
      retablir();
      // Plus aucune carte : l'écran d'accueil de Mes cartes, avec le bandeau des trois lots.
      expect(await screen.findByText(/Tu n'as encore saisi aucune carte/)).toBeVisible();
      expect(services.collectionStore.getState().pools).toEqual([]);
      expect(screen.getByRole('status')).toHaveTextContent(/^3 lots supprimés\s*Annuler/);

      // « Annuler » remet tout ce qui est parti depuis que le bandeau est là, pas le dernier seul.
      await user.click(screen.getByRole('button', { name: 'Annuler' }));
      const brumes = await screen.findByRole('region', { name: 'Brumes de Test' });
      expect(within(brumes).getByRole('link', { name: /Boosters du samedi/ })).toBeVisible();
      expect(within(brumes).getByRole('link', { name: /Avant-première/ })).toBeVisible();
      expect(screen.getByRole('link', { name: /Scellé entre amis/ })).toHaveFocus();
      expect(services.collectionStore.getState().pools).toEqual(avant);
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    });
  });
});
