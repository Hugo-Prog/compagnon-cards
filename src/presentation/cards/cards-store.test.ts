import { describe, expect, it, vi } from 'vitest';
import {
  CARDS_FORMAT,
  createLoadSetCards,
  type LoadSetCards,
  type LoadSetCardsResult,
} from '../../application/cards/load-set-cards';
import type { CachedCards, CardStore } from '../../application/ports/card-store';
import type { Card } from '../../domain/cards/card';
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

describe('createCardsStore : cartes montrées tout de suite, renouvelées en arrière-plan', () => {
  /** Une promesse qu'on résout à la main : un réseau qui tarde. */
  function differe<T>() {
    let resolve: (value: T) => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }
  /** Laisse passer les lectures du cache (des promesses déjà résolues). */
  const unInstant = () => new Promise((resolve) => setTimeout(resolve, 0));

  const JOUR = 24 * 60 * 60 * 1000;
  const maintenant = new Date('2026-12-22T12:00:00Z');
  const hier = new Date(maintenant.getTime() - JOUR);
  const clock = { now: () => maintenant };
  // Une carte gardée au format 5 : sans grande image, sans rien de ce qui est venu après.
  const ancienne = makeCard({
    id: 'c1',
    name: 'Old Bear',
    images: {
      small: 'https://cards.example.test/small/c1.jpg',
      normal: 'https://cards.example.test/normal/c1.jpg',
      artCrop: 'https://cards.example.test/art_crop/c1.jpg',
    },
  });
  const fraiche = makeCard({ id: 'c1', name: 'Fresh Bear' });

  /** Le cache de l'appareil, en mémoire. */
  function appareil(entry?: CachedCards): CardStore {
    let gardee = entry ?? null;
    return {
      read: () => Promise.resolve(gardee),
      list: () => Promise.resolve([]),
      write: (_code, nouvelle) => {
        gardee = nouvelle;
        return Promise.resolve();
      },
    };
  }

  /** Le magasin branché sur le vrai cas d'usage, avec un réseau qu'on fait répondre à la main. */
  function magasin(entry?: CachedCards) {
    const reseau = differe<Card[]>();
    const fetchSetCards = vi.fn(() => reseau.promise);
    const store = createCardsStore(
      createLoadSetCards({ catalog: { fetchSetCards }, store: appareil(entry), clock }),
    );
    return { store, reseau, fetchSetCards, tst: () => store.getState().bySet.tst };
  }

  it('montre les cartes d’un cache du format 5 sans attendre le réseau, puis les remplace', async () => {
    const { store, reseau, fetchSetCards, tst } = magasin({
      cards: [ancienne],
      fetchedAt: hier,
      format: 5,
    });
    const chargement = store.getState().load('tst');
    expect(tst()).toMatchObject({ status: 'loading', refreshing: false });
    await unInstant();

    // Le réseau n'a pas répondu : les cartes de l'appareil sont déjà prêtes.
    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(tst()).toEqual({
      status: 'ready',
      cards: [ancienne],
      fetchedAt: hier,
      source: 'cache',
      refreshing: true,
      errorMessage: null,
    });

    reseau.resolve([fraiche]);
    await chargement;
    expect(tst()).toEqual({
      status: 'ready',
      cards: [fraiche],
      fetchedAt: maintenant,
      source: 'network',
      refreshing: false,
      errorMessage: null,
    });
  });

  it('ne repasse jamais par « chargement » une fois les cartes montrées', async () => {
    const { store, reseau } = magasin({ cards: [ancienne], fetchedAt: hier, format: 5 });
    const etats: string[] = [];
    store.subscribe((state) => {
      const entry = state.bySet.tst;
      if (entry) etats.push(`${entry.status}${entry.refreshing ? ' (renouvellement)' : ''}`);
    });
    const chargement = store.getState().load('tst');
    await unInstant();
    reseau.resolve([fraiche]);
    await chargement;

    expect(etats).toEqual(['loading', 'ready (renouvellement)', 'ready']);
  });

  it('garde les cartes de l’appareil si le réseau échoue, sans message d’erreur', async () => {
    const { store, reseau, tst } = magasin({ cards: [ancienne], fetchedAt: hier, format: 5 });
    const chargement = store.getState().load('tst');
    await unInstant();
    const montrees = tst()?.cards;

    reseau.reject(new Error('hors ligne'));
    await chargement;
    expect(tst()).toEqual({
      status: 'ready',
      cards: [ancienne],
      // La vraie date du cache, pour « cartes en cache du … ».
      fetchedAt: hier,
      source: 'stale-cache',
      refreshing: false,
      errorMessage: null,
    });
    // La même liste : les écrans qui la montrent n'ont rien à recalculer.
    expect(tst()?.cards).toBe(montrees);
  });

  it('ne télécharge pas deux fois quand le chargement est redemandé pendant le renouvellement', async () => {
    const { store, reseau, fetchSetCards, tst } = magasin({
      cards: [ancienne],
      fetchedAt: hier,
      format: 5,
    });
    const chargement = store.getState().load('tst');
    await unInstant();
    expect(tst()?.refreshing).toBe(true);

    // Un autre écran s'ouvre sur la même extension, puis un troisième.
    await store.getState().load('tst');
    await store.getState().load('tst');
    expect(fetchSetCards).toHaveBeenCalledTimes(1);

    reseau.resolve([fraiche]);
    await chargement;
    await store.getState().load('tst');
    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(tst()).toMatchObject({ source: 'network', refreshing: false });
  });

  it('ne change rien pour un cache encore valide : aucun appel réseau, aucun renouvellement', async () => {
    const { store, fetchSetCards } = magasin({
      cards: [ancienne],
      fetchedAt: hier,
      format: CARDS_FORMAT,
    });
    const renouvellements: boolean[] = [];
    store.subscribe((state) => renouvellements.push(state.bySet.tst?.refreshing ?? false));
    await store.getState().load('tst');

    expect(fetchSetCards).not.toHaveBeenCalled();
    expect(renouvellements).toEqual([false, false]);
    expect(store.getState().bySet.tst).toMatchObject({
      status: 'ready',
      cards: [ancienne],
      fetchedAt: hier,
      source: 'cache',
    });
  });

  it('sans cache, reste en « chargement » jusqu’à la réponse du réseau', async () => {
    const { store, reseau, tst } = magasin();
    const chargement = store.getState().load('tst');
    await unInstant();
    expect(tst()).toMatchObject({ status: 'loading', cards: [], refreshing: false });

    reseau.resolve([fraiche]);
    await chargement;
    expect(tst()).toMatchObject({ status: 'ready', source: 'network', refreshing: false });
  });

  it('sans cache et sans réseau, passe en erreur comme avant', async () => {
    const { store, reseau, tst } = magasin();
    const chargement = store.getState().load('tst');
    reseau.reject(new Error('hors ligne'));
    await chargement;
    expect(tst()).toMatchObject({ status: 'error', errorMessage: CARDS_ERROR_MESSAGE });
  });

  it('garde aussi les cartes montrées si le chargement plante après coup', async () => {
    const fin = differe<LoadSetCardsResult>();
    const load: LoadSetCards = (_code, options) => {
      options?.onStale?.({ cards: [ancienne], fetchedAt: hier });
      return fin.promise;
    };
    const store = createCardsStore(load);
    const chargement = store.getState().load('tst');
    expect(store.getState().bySet.tst).toMatchObject({ status: 'ready', refreshing: true });

    fin.reject(new Error('imprévu'));
    await chargement;
    expect(store.getState().bySet.tst).toEqual({
      status: 'ready',
      cards: [ancienne],
      fetchedAt: hier,
      source: 'stale-cache',
      refreshing: false,
      errorMessage: null,
    });
  });
});
