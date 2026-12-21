import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { NO_FILTERS } from '../../domain/cards/card-filters';
import {
  CARDS_ERROR_MESSAGE,
  CARDS_OFFLINE_MESSAGE,
  createCardsStore,
  filtersOf,
} from './cards-store';

const resultat = { cards: [makeCard()], fetchedAt: new Date(), source: 'network' as const };

describe('createCardsStore', () => {
  it('charge les cartes d’une extension une seule fois', async () => {
    const load = vi.fn(() => Promise.resolve(resultat));
    const store = createCardsStore(load);
    await Promise.all([store.getState().load('tst'), store.getState().load('tst')]);
    await store.getState().load('tst');

    expect(load).toHaveBeenCalledOnce();
    expect(store.getState().bySet.tst).toMatchObject({ status: 'ready', source: 'network' });
  });

  it('recharge les cartes d’une extension déjà chargée', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ...resultat, source: 'stale-cache' })
      .mockResolvedValueOnce(resultat);
    const store = createCardsStore(load);
    await store.getState().load('tst');
    expect(store.getState().bySet.tst?.source).toBe('stale-cache');

    await store.getState().reload('tst');
    expect(load).toHaveBeenCalledTimes(2);
    expect(store.getState().bySet.tst).toMatchObject({ status: 'ready', source: 'network' });
  });

  it('ne relance pas un chargement en cours', async () => {
    const load = vi.fn(() => Promise.resolve(resultat));
    const store = createCardsStore(load);
    await Promise.all([store.getState().load('tst'), store.getState().reload('tst')]);
    expect(load).toHaveBeenCalledOnce();
  });

  it('passe en erreur avec un message lisible', async () => {
    const store = createCardsStore(() => Promise.reject(new Error('technique')));
    await store.getState().load('tst');
    expect(store.getState().bySet.tst).toMatchObject({
      status: 'error',
      errorMessage: CARDS_ERROR_MESSAGE,
    });
  });

  it('dit que l’appareil est hors ligne quand le navigateur le sait', async () => {
    const enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const store = createCardsStore(() => Promise.reject(new Error('réseau')));
    await store.getState().load('tst');
    expect(store.getState().bySet.tst?.errorMessage).toBe(CARDS_OFFLINE_MESSAGE);
    enLigne.mockRestore();
  });

  it('garde des filtres séparés par extension', () => {
    const store = createCardsStore(() => Promise.resolve(resultat));
    store.getState().setFilters('aaa', { rarities: ['rare'] });
    store.getState().setFilters('aaa', { query: 'ours' });

    expect(filtersOf(store.getState(), 'aaa')).toMatchObject({ rarities: ['rare'], query: 'ours' });
    expect(filtersOf(store.getState(), 'bbb')).toEqual(NO_FILTERS);

    store.getState().resetFilters('aaa');
    expect(filtersOf(store.getState(), 'aaa')).toEqual(NO_FILTERS);
  });
});
