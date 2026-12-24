import { describe, expect, it, vi } from 'vitest';
import {
  CARDS_FORMAT,
  createLoadSetCards,
  UnavailableSetError,
  type LoadSetCards,
  type LoadSetCardsResult,
} from '../../application/cards/load-set-cards';
import type { CachedCards, CardStore } from '../../application/ports/card-store';
import { createLoadSets } from '../../application/sets/load-sets';
import type { Card } from '../../domain/cards/card';
import type { SetInfo } from '../../domain/sets/set-info';
import { makeCard, makeSet } from '../../test/fixtures';
import { NO_FILTERS } from '../../domain/cards/card-filters';
import {
  CARDS_BUSY_MESSAGE,
  CARDS_ERROR_MESSAGE,
  CARDS_OFFLINE_MESSAGE,
  createCardsStore,
  filtersOf,
  unavailableSetMessage,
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

  it('dit qu’une extension n’est pas proposée, sans parler de connexion, même hors ligne', async () => {
    const message =
      '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici.';
    expect(unavailableSetMessage('plst')).toBe(message);
    for (const enLigne of [true, false]) {
      const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(enLigne);
      const store = createCardsStore(() => Promise.reject(new UnavailableSetError('plst')));
      await store.getState().load('plst');
      expect(store.getState().bySet.plst).toMatchObject({ status: 'error', errorMessage: message });
      reseau.mockRestore();
    }
  });

  it('charge vraiment le cas d’usage : « The List » passe en erreur sans aucun appel', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard()]));
    const read = vi.fn(() => Promise.resolve(null));
    const store = createCardsStore(
      createLoadSetCards({
        catalog: { fetchSetCards },
        store: { read, write: () => Promise.resolve() } as unknown as CardStore,
        clock: { now: () => new Date() },
      }),
    );
    await store.getState().load('plst');
    expect(store.getState().bySet.plst?.errorMessage).toBe(unavailableSetMessage('plst'));
    expect(fetchSetCards).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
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
        incomplete: false,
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
      readAll: () => Promise.resolve(gardee?.cards ?? []),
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
      incomplete: false,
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
      incomplete: false,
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
    // Un état par changement de l'entrée, comme le voit un écran abonné à cette extension
    // (l'avancement du téléchargement est noté à part, dans `downloads`).
    store.subscribe((state, before) => {
      const entry = state.bySet.tst;
      if (entry && entry !== before.bySet.tst) {
        etats.push(`${entry.status}${entry.refreshing ? ' (renouvellement)' : ''}`);
      }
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
      incomplete: false,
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

  it('montre un cache encore valide dès qu’il est lu, sans aucun appel réseau', async () => {
    const { store, fetchSetCards } = magasin({
      cards: [ancienne],
      fetchedAt: hier,
      format: CARDS_FORMAT,
    });
    const etats: string[] = [];
    const listes = new Set<readonly Card[]>();
    store.subscribe((state) => {
      const entry = state.bySet.tst;
      if (!entry) return;
      etats.push(`${entry.status}${entry.refreshing ? ' (vérification)' : ''}`);
      if (entry.status === 'ready') listes.add(entry.cards);
    });
    await store.getState().load('tst');

    expect(fetchSetCards).not.toHaveBeenCalled();
    // Prêtes tout de suite, puis confirmées à jour : la même liste, rien à recalculer.
    expect(etats).toEqual(['loading', 'ready (vérification)', 'ready']);
    expect(listes.size).toBe(1);
    expect(store.getState().bySet.tst).toEqual({
      status: 'ready',
      incomplete: false,
      cards: [ancienne],
      fetchedAt: hier,
      source: 'cache',
      refreshing: false,
      errorMessage: null,
    });
  });

  it('montre des cartes à jour sans attendre la liste des extensions, elle périmée', async () => {
    // La liste gardée a 8 jours : le vrai cas d'usage la redemande à Scryfall, qui tarde.
    const liste = differe<SetInfo[]>();
    const fetchAll = vi.fn(() => liste.promise);
    const loadSets = createLoadSets({
      catalog: { fetchAll },
      cache: {
        read: () =>
          Promise.resolve({
            sets: [makeSet({ code: 'tst' })],
            fetchedAt: new Date(maintenant.getTime() - 8 * JOUR),
          }),
        write: () => Promise.resolve(),
      },
      clock,
    });
    const fetchSetCards = vi.fn(() => Promise.resolve([fraiche]));
    const store = createCardsStore(
      createLoadSetCards({
        catalog: { fetchSetCards },
        store: appareil({ cards: [ancienne], fetchedAt: hier, format: CARDS_FORMAT }),
        clock,
        listSets: async () => (await loadSets()).sets,
      }),
    );
    const tst = () => store.getState().bySet.tst;
    const chargement = store.getState().load('tst');
    await unInstant();

    // La liste n'est pas arrivée : les cartes de l'appareil sont déjà prêtes.
    expect(fetchAll).toHaveBeenCalledTimes(1);
    expect(tst()).toEqual({
      status: 'ready',
      incomplete: false,
      cards: [ancienne],
      fetchedAt: hier,
      source: 'cache',
      refreshing: true,
      errorMessage: null,
    });

    // Elle confirme que rien ne manque : les mêmes cartes restent, sans téléchargement.
    liste.resolve([makeSet({ code: 'tst' })]);
    await chargement;
    expect(tst()).toEqual({
      status: 'ready',
      incomplete: false,
      cards: [ancienne],
      fetchedAt: hier,
      source: 'cache',
      refreshing: false,
      errorMessage: null,
    });
    expect(fetchSetCards).not.toHaveBeenCalled();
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

  it('une extension sans carte s’ouvre vide, sans message d’erreur ni nouvel écran', async () => {
    // Scryfall ne trouve rien (extension numérique, ou sans carte anglaise ni française).
    const sansCache = magasin();
    const premier = sansCache.store.getState().load('tst');
    sansCache.reseau.resolve([]);
    await premier;
    expect(sansCache.tst()).toMatchObject({
      status: 'ready',
      incomplete: false,
      cards: [],
      source: 'network',
      errorMessage: null,
    });

    // Avec des cartes sur l'appareil : elles restent, comme quand le réseau échoue.
    const avecCache = magasin({ cards: [ancienne], fetchedAt: hier, format: 5 });
    const second = avecCache.store.getState().load('tst');
    await unInstant();
    avecCache.reseau.resolve([]);
    await second;
    expect(avecCache.tst()).toEqual({
      status: 'ready',
      incomplete: false,
      cards: [ancienne],
      fetchedAt: hier,
      source: 'stale-cache',
      refreshing: false,
      errorMessage: null,
    });
  });

  it('des fiches que le catalogue n’a pas su lire font un chargement échoué, sans autre message', async () => {
    // L'erreur du catalogue quand le schéma refuse chaque fiche reçue (nom et champ de
    // `ScryfallError`, que la présentation ne connaît pas).
    const illisible = Object.assign(new Error('Aucune des 4 fiches reçues n’est lisible'), {
      name: 'ScryfallError',
      kind: 'invalid-response',
    });
    const sansCache = magasin();
    const premier = sansCache.store.getState().load('tst');
    sansCache.reseau.reject(illisible);
    await premier;
    expect(sansCache.tst()).toMatchObject({
      status: 'error',
      cards: [],
      errorMessage: CARDS_ERROR_MESSAGE,
    });

    const avecCache = magasin({ cards: [ancienne], fetchedAt: hier, format: 5 });
    const second = avecCache.store.getState().load('tst');
    await unInstant();
    avecCache.reseau.reject(illisible);
    await second;
    expect(avecCache.tst()).toMatchObject({
      status: 'ready',
      incomplete: false,
      cards: [ancienne],
      source: 'stale-cache',
      errorMessage: null,
    });
  });

  it('garde aussi les cartes montrées si le chargement plante après coup', async () => {
    const fin = differe<LoadSetCardsResult>();
    const load: LoadSetCards = (_code, options) => {
      options?.onDeviceCards?.({ cards: [ancienne], fetchedAt: hier });
      return fin.promise;
    };
    const store = createCardsStore(load);
    const chargement = store.getState().load('tst');
    expect(store.getState().bySet.tst).toMatchObject({ status: 'ready', refreshing: true });

    fin.reject(new Error('imprévu'));
    await chargement;
    expect(store.getState().bySet.tst).toEqual({
      status: 'ready',
      incomplete: false,
      cards: [ancienne],
      fetchedAt: hier,
      source: 'stale-cache',
      refreshing: false,
      errorMessage: null,
    });
  });

  describe('avec le correctif 0.4.0-beta.2 : format 7 et arrêt des appels après un 429', () => {
    // Une carte gardée au format 6 de la v0.5 : tous ses champs, mais des adresses JPEG.
    const jpeg = makeCard({
      id: 'c1',
      name: 'Old Bear',
      images: {
        small: 'https://cards.example.test/small/front/c/1/c1.jpg?1700000000',
        normal: 'https://cards.example.test/normal/front/c/1/c1.jpg?1700000000',
        large: 'https://cards.example.test/large/front/c/1/c1.jpg?1700000000',
        artCrop: 'https://cards.example.test/art_crop/front/c/1/c1.jpg?1700000000',
      },
    });
    /** L'erreur des adaptateurs quand les appels sont à l'arrêt : elle porte le délai à attendre. */
    const aLArret = () =>
      Object.assign(new Error('Appels à Scryfall à l’arrêt'), { retryAfterMs: 45_000 });

    it('montre tout de suite un cache du format 6, puis ses cartes aux adresses WebP', async () => {
      expect(CARDS_FORMAT).toBe(8);
      const { store, reseau, tst } = magasin({ cards: [jpeg], fetchedAt: hier, format: 6 });
      const chargement = store.getState().load('tst');
      await unInstant();

      expect(tst()).toMatchObject({ status: 'ready', cards: [jpeg], refreshing: true });
      expect(tst()?.cards[0]?.images?.small).toContain('/small/');

      reseau.resolve([fraiche]);
      await chargement;
      expect(tst()).toMatchObject({ status: 'ready', source: 'network', refreshing: false });
      expect(tst()?.cards[0]?.images?.small).toContain('/thumb/');
    });

    it('pendant l’arrêt, garde les cartes montrées : ni écran vide, ni « Patiente une minute »', async () => {
      const { store, reseau, fetchSetCards, tst } = magasin({
        cards: [jpeg],
        fetchedAt: hier,
        format: 6,
      });
      const etats: string[] = [];
      store.subscribe((state, before) => {
        const entry = state.bySet.tst;
        if (entry && entry !== before.bySet.tst) {
          etats.push(`${entry.status} ${String(entry.cards.length)}`);
        }
      });
      const chargement = store.getState().load('tst');
      await unInstant();
      const montrees = tst()?.cards;

      reseau.reject(aLArret());
      await chargement;

      expect(tst()).toEqual({
        status: 'ready',
        incomplete: false,
        cards: [jpeg],
        fetchedAt: hier,
        source: 'stale-cache',
        refreshing: false,
        errorMessage: null,
      });
      expect(tst()?.cards).toBe(montrees);
      // Jamais d'état sans carte une fois celles de l'appareil montrées.
      expect(etats).toEqual(['loading 0', 'ready 1', 'ready 1']);

      // Aucun nouvel essai automatique : un autre écran sur la même extension ne redemande rien.
      await store.getState().load('tst');
      expect(fetchSetCards).toHaveBeenCalledTimes(1);
    });

    it('un chargement qui plante sur l’arrêt après coup garde aussi les cartes montrées', async () => {
      const load: LoadSetCards = (_code, options) => {
        options?.onDeviceCards?.({ cards: [jpeg], fetchedAt: hier });
        return Promise.reject(Object.assign(new Error('trop de requêtes'), { status: 429 }));
      };
      const store = createCardsStore(load);
      await store.getState().load('tst');

      expect(store.getState().bySet.tst).toEqual({
        status: 'ready',
        incomplete: false,
        cards: [jpeg],
        fetchedAt: hier,
        source: 'stale-cache',
        refreshing: false,
        errorMessage: null,
      });
    });

    it('sans carte sur l’appareil, l’arrêt donne toujours le message « Patiente une minute »', async () => {
      const { store, reseau, tst } = magasin();
      const chargement = store.getState().load('tst');
      reseau.reject(aLArret());
      await chargement;

      expect(tst()).toMatchObject({
        status: 'error',
        cards: [],
        refreshing: false,
        errorMessage: CARDS_BUSY_MESSAGE,
      });
    });
  });

  describe('refresh (cartes relues après un téléchargement pour le hors ligne)', () => {
    const relues = { cards: [fraiche], fetchedAt: maintenant, source: 'cache' as const };

    it('rend des cartes qui ne sont plus « en renouvellement »', async () => {
      const load = vi
        .fn<LoadSetCards>()
        .mockResolvedValueOnce({ cards: [ancienne], fetchedAt: hier, source: 'stale-cache' })
        .mockResolvedValueOnce(relues);
      const store = createCardsStore(load);
      await store.getState().load('tst');
      await store.getState().refresh('tst');

      expect(store.getState().bySet.tst).toEqual({
        status: 'ready',
        incomplete: false,
        cards: [fraiche],
        fetchedAt: maintenant,
        source: 'cache',
        refreshing: false,
        errorMessage: null,
      });
      // Le rappel des cartes de l'appareil ne sert qu'au premier chargement.
      expect(load.mock.calls[1]).toEqual(['tst']);
    });

    it('pendant un renouvellement, ses cartes tiennent même si le chargement en cours échoue ensuite', async () => {
      const fin = differe<LoadSetCardsResult>();
      const load = vi
        .fn<LoadSetCards>()
        .mockImplementationOnce((_code, options) => {
          options?.onDeviceCards?.({ cards: [ancienne], fetchedAt: hier });
          return fin.promise;
        })
        .mockResolvedValueOnce(relues);
      const store = createCardsStore(load);
      const chargement = store.getState().load('tst');
      expect(store.getState().bySet.tst).toMatchObject({ cards: [ancienne], refreshing: true });

      await store.getState().refresh('tst');
      expect(store.getState().bySet.tst).toMatchObject({ cards: [fraiche], refreshing: false });

      fin.reject(Object.assign(new Error('à l’arrêt'), { retryAfterMs: 45_000 }));
      await chargement;
      // Ni erreur, ni retour aux cartes d'avant, ni fausse origine « faute de réseau ».
      expect(store.getState().bySet.tst).toEqual({
        status: 'ready',
        incomplete: false,
        cards: [fraiche],
        fetchedAt: maintenant,
        source: 'cache',
        refreshing: false,
        errorMessage: null,
      });
    });

    it('pendant un renouvellement, le chargement en cours qui aboutit remet son résultat', async () => {
      const fin = differe<LoadSetCardsResult>();
      const load = vi
        .fn<LoadSetCards>()
        .mockImplementationOnce((_code, options) => {
          options?.onDeviceCards?.({ cards: [ancienne], fetchedAt: hier });
          return fin.promise;
        })
        .mockRejectedValueOnce(new Error('IndexedDB indisponible'));
      const store = createCardsStore(load);
      const chargement = store.getState().load('tst');

      // Une relecture en échec ne touche à rien : toujours en renouvellement.
      await store.getState().refresh('tst');
      expect(store.getState().bySet.tst).toMatchObject({ cards: [ancienne], refreshing: true });

      fin.resolve({ cards: [fraiche], fetchedAt: maintenant, source: 'network' });
      await chargement;
      expect(store.getState().bySet.tst).toMatchObject({
        cards: [fraiche],
        source: 'network',
        refreshing: false,
      });
    });
  });
});
