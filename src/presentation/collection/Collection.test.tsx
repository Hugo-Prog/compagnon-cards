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

async function setup(avecLots = true) {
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
  return { ...renderRoute('/mes-cartes', services), user: userEvent.setup() };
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
