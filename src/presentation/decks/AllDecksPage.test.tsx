import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Deck } from '../../domain/deck/deck';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import { groupDecksBySet } from './AllDecksPage';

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

describe('tous les decks gardés', () => {
  it('range les decks par extension, la plus récente d’abord', () => {
    const groups = groupDecksBySet([deck('a', 'tst', 1), deck('b', 'bbb', 3), deck('c', 'tst', 2)]);
    expect(groups.map((g) => [g.set, g.decks.map((d) => d.id)])).toEqual([
      ['bbb', ['b']],
      ['tst', ['c', 'a']],
    ]);
  });

  it('invite à saisir ses cartes quand aucun deck n’est gardé', async () => {
    renderRoute('/decks', services());
    expect(await screen.findByText(/Aucun deck gardé pour l'instant/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Voir mes cartes' })).toHaveAttribute(
      'href',
      '/mes-cartes',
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
