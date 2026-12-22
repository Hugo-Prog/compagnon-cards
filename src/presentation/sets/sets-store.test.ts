import { describe, expect, it, vi } from 'vitest';
import type { LoadSetsResult } from '../../application/sets/load-sets';
import { makeSet } from '../../test/fixtures';
import { createSetsStore, LOAD_BUSY_MESSAGE, LOAD_ERROR_MESSAGE } from './sets-store';

const resultat: LoadSetsResult = {
  sets: [makeSet()],
  fetchedAt: new Date('2026-12-10T12:00:00Z'),
  source: 'network',
};

describe('createSetsStore', () => {
  it('passe de « idle » à « ready » avec les données chargées', async () => {
    const store = createSetsStore(() => Promise.resolve(resultat));
    expect(store.getState().status).toBe('idle');

    await store.getState().load();

    expect(store.getState()).toMatchObject({
      status: 'ready',
      source: 'network',
      sets: resultat.sets,
    });
  });

  it('passe en « error » avec un message lisible', async () => {
    const store = createSetsStore(() => Promise.reject(new Error('technique')));
    await store.getState().load();
    expect(store.getState()).toMatchObject({ status: 'error', errorMessage: LOAD_ERROR_MESSAGE });
  });

  it('dit de patienter quand Scryfall répond « trop de requêtes »', async () => {
    const tropDeRequetes = Object.assign(new Error('Scryfall demande de ralentir'), {
      status: 429,
    });
    const store = createSetsStore(() => Promise.reject(tropDeRequetes));
    await store.getState().load();
    expect(store.getState()).toMatchObject({ status: 'error', errorMessage: LOAD_BUSY_MESSAGE });
  });

  it('ignore un second chargement pendant le premier', async () => {
    const loadSets = vi.fn(() => Promise.resolve(resultat));
    const store = createSetsStore(loadSets);
    await Promise.all([store.getState().load(), store.getState().load()]);
    expect(loadSets).toHaveBeenCalledOnce();
  });

  it('mémorise la recherche et le filtre', () => {
    const store = createSetsStore(() => Promise.resolve(resultat));
    store.getState().setQuery('fond');
    store.getState().setShowAll(true);
    expect(store.getState()).toMatchObject({ query: 'fond', showAll: true });
  });
});
