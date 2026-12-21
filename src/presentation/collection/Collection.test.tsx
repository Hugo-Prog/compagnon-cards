import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPoolUseCases } from '../../application/collection/pools';
import type { Card } from '../../domain/cards/card';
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

async function setup(avecLots = true, adresse = '/mes-cartes') {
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
  const services = makeServices({
    collectionStore: createCollectionStore(pools),
    cardsStore: createCardsStore((code) =>
      Promise.resolve({ cards: CARTES[code] ?? [], fetchedAt: new Date(), source: 'cache' }),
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
});
