import { describe, expect, it, vi } from 'vitest';
import type { LoadSetCards } from '../../application/cards/load-set-cards';
import { makeCard } from '../../test/fixtures';
import { NO_FILTERS } from '../../domain/cards/card-filters';
import {
  CARDS_BUSY_MESSAGE,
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

  it('dit de patienter quand Scryfall répond « trop de requêtes »', async () => {
    const tropDeRequetes = Object.assign(new Error('Scryfall demande de ralentir'), {
      status: 429,
    });
    const store = createCardsStore(() => Promise.reject(tropDeRequetes));
    await store.getState().load('tst');
    expect(store.getState().bySet.tst).toMatchObject({
      status: 'error',
      errorMessage: CARDS_BUSY_MESSAGE,
    });
  });

  it('dit de patienter quand les appels à Scryfall sont à l’arrêt (requête sans réponse)', async () => {
    const aLArret = Object.assign(new Error('Scryfall ne répond pas'), { retryAfterMs: 60_000 });
    const store = createCardsStore(() => Promise.reject(aLArret));
    await store.getState().load('tst');
    expect(store.getState().bySet.tst?.errorMessage).toBe(CARDS_BUSY_MESSAGE);
    // Le message ne pousse pas à réessayer tout de suite.
    expect(CARDS_BUSY_MESSAGE).toContain('Patiente une minute');
  });

  describe('refresh', () => {
    const anciennes = {
      ...resultat,
      cards: [makeCard({ id: 'ancienne' })],
      source: 'stale-cache' as const,
    };
    const nouvelles = { ...resultat, cards: [makeCard({ id: 'nouvelle' })] };

    it('remplace les cartes affichées par celles rechargées ailleurs, sans repasser par « chargement »', async () => {
      const load = vi
        .fn<LoadSetCards>()
        .mockResolvedValueOnce(anciennes)
        .mockResolvedValueOnce(nouvelles);
      const store = createCardsStore(load);
      await store.getState().load('tst');
      const etats: (string | undefined)[] = [];
      store.subscribe((s) => etats.push(s.bySet.tst?.status));

      await store.getState().refresh('tst');

      expect(store.getState().bySet.tst).toMatchObject({
        status: 'ready',
        source: 'network',
        cards: [{ id: 'nouvelle' }],
      });
      expect(etats).toEqual(['ready']);
    });

    it('garde les cartes affichées si la relecture échoue', async () => {
      const load = vi
        .fn<LoadSetCards>()
        .mockResolvedValueOnce(anciennes)
        .mockRejectedValueOnce(new Error('IndexedDB indisponible'));
      const store = createCardsStore(load);
      await store.getState().load('tst');

      await store.getState().refresh('tst');

      expect(store.getState().bySet.tst).toMatchObject({
        status: 'ready',
        cards: [{ id: 'ancienne' }],
      });
    });

    it('ne charge rien pour une extension qui n’est pas affichée, en cours ou en erreur', async () => {
      const load = vi.fn<LoadSetCards>().mockRejectedValueOnce(new Error('technique'));
      const store = createCardsStore(load);

      await store.getState().refresh('tst');
      expect(load).not.toHaveBeenCalled();

      await store.getState().load('tst');
      await store.getState().refresh('tst');
      expect(load).toHaveBeenCalledOnce();
      expect(store.getState().bySet.tst?.status).toBe('error');
    });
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
