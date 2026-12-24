import { describe, expect, it, vi } from 'vitest';
import { makeCard, makeSet } from '../../test/fixtures';
import type { CachedCards, CardStore } from '../ports/card-store';
import { CARDS_FORMAT, createLoadSetCards, UnavailableSetError } from './load-set-cards';

const JOUR = 24 * 60 * 60 * 1000;
const maintenant = new Date('2026-12-10T12:00:00Z');
const clock = { now: () => maintenant };
/** Le troisième argument donné au catalogue : de quoi suivre le téléchargement. */
const suivi = { onProgress: expect.any(Function) as unknown };

function memoryStore(initial: Record<string, CachedCards> = {}): CardStore & {
  entries: Record<string, CachedCards>;
} {
  return {
    entries: { ...initial },
    read(code) {
      return Promise.resolve(this.entries[code] ?? null);
    },
    list() {
      return Promise.resolve(
        Object.entries(this.entries).map(([setCode, entry]) => ({
          setCode,
          bonusSets: entry.bonusSets ?? [],
        })),
      );
    },
    write(code, entry) {
      this.entries[code] = entry;
      return Promise.resolve();
    },
    readAll() {
      return Promise.resolve(Object.values(this.entries).flatMap((entry) => entry.cards));
    },
  };
}

describe('createLoadSetCards', () => {
  it('télécharge, met en minuscules le code et enregistre par extension', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard()]));
    const store = memoryStore();
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('TST');

    expect(fetchSetCards).toHaveBeenCalledWith('tst', [], suivi);
    expect(result).toMatchObject({ source: 'network', fetchedAt: maintenant });
    expect(store.entries.tst?.cards).toHaveLength(1);
  });

  it('refuse une extension que l’appli ne propose pas, sans lire le cache ni appeler le réseau', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard()]));
    const store = memoryStore();
    const read = vi.spyOn(store, 'read');
    const listSets = vi.fn(() => Promise.resolve([makeSet({ code: 'plst' })]));
    const onDeviceCards = vi.fn();
    const load = createLoadSetCards({ catalog: { fetchSetCards }, store, clock, listSets });

    const erreur: unknown = await load('PLST', { onDeviceCards }).catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(UnavailableSetError);
    expect((erreur as UnavailableSetError).setCode).toBe('plst');
    expect(fetchSetCards).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(listSets).not.toHaveBeenCalled();
    expect(onDeviceCards).not.toHaveBeenCalled();
    expect(store.entries).toEqual({});
  });

  it('sert le cache de moins de 7 jours sans appel réseau', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([]));
    const store = memoryStore({
      tst: {
        cards: [makeCard({ id: 'en-cache' })],
        fetchedAt: new Date(maintenant.getTime() - 6 * JOUR),
        format: CARDS_FORMAT,
      },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(result.source).toBe('cache');
    expect(result.cards[0]?.id).toBe('en-cache');
    expect(fetchSetCards).not.toHaveBeenCalled();
  });

  it('respecte une durée de cache personnalisée', async () => {
    const store = memoryStore({
      tst: {
        cards: [makeCard({ id: 'en-cache' })],
        fetchedAt: new Date(maintenant.getTime() - 2 * JOUR),
        format: CARDS_FORMAT,
      },
    });
    const catalog = { fetchSetCards: () => Promise.resolve([makeCard()]) };
    const result = await createLoadSetCards({ catalog, store, clock, maxAgeMs: JOUR })('tst');
    expect(result.source).toBe('network');
  });

  describe('extension revenue sans aucune carte', () => {
    // Le catalogue rend une liste vide quand Scryfall ne trouve rien (extension numérique, ou
    // sans impression anglaise ni française). Des fiches reçues et toutes refusées par le
    // schéma sont une erreur du catalogue, pas une liste vide.
    const vide = () => vi.fn(() => Promise.resolve<ReturnType<typeof makeCard>[]>([]));
    const gardee = makeCard({ id: 'gardee' });
    const ilYaHuitJours = new Date(maintenant.getTime() - 8 * JOUR);

    it('sans carte sur l’appareil : la liste vide est gardée, et pas redemandée avant 7 jours', async () => {
      const store = memoryStore();
      const fetchSetCards = vide();
      const charger = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });

      await expect(charger('tst')).resolves.toMatchObject({ cards: [], source: 'network' });
      expect(store.entries.tst).toMatchObject({ cards: [], format: CARDS_FORMAT });
      // La prochaine visite ne redemande rien à Scryfall.
      await expect(charger('tst')).resolves.toMatchObject({ cards: [], source: 'cache' });
      expect(fetchSetCards).toHaveBeenCalledTimes(1);
    });

    it('ne remplace pas un cache périmé : ses cartes restent servies, avec leur vraie date', async () => {
      const avant = { cards: [gardee], fetchedAt: ilYaHuitJours, format: CARDS_FORMAT };
      const store = memoryStore({ tst: avant });
      const result = await createLoadSetCards({
        catalog: { fetchSetCards: vide() },
        store,
        clock,
      })('tst');

      expect(result).toEqual({ cards: [gardee], fetchedAt: ilYaHuitJours, source: 'stale-cache' });
      expect(store.entries.tst).toBe(avant);
    });

    it('ne remplace pas non plus un cache d’un ancien format, qu’il dit ancien', async () => {
      const avant = { cards: [gardee], fetchedAt: ilYaHuitJours, format: 5 };
      const store = memoryStore({ tst: avant });
      const onDeviceCards = vi.fn();
      const result = await createLoadSetCards({
        catalog: { fetchSetCards: vide() },
        store,
        clock,
      })('tst', { onDeviceCards });

      expect(onDeviceCards).toHaveBeenCalledWith({ cards: [gardee], fetchedAt: ilYaHuitJours });
      expect(result).toMatchObject({ cards: [gardee], source: 'stale-cache', outdated: true });
      expect(store.entries.tst).toBe(avant);
    });

    it('sans cache, l’erreur d’un catalogue qui n’a rien su lire remonte, et rien n’est écrit', async () => {
      const store = memoryStore();
      const illisible = new Error('aucune fiche lisible');
      const charger = createLoadSetCards({
        catalog: { fetchSetCards: () => Promise.reject(illisible) },
        store,
        clock,
      });

      await expect(charger('tst')).rejects.toBe(illisible);
      expect(store.entries.tst).toBeUndefined();
    });

    it('redemande une liste vide de plus de 7 jours, et garde les cartes qui arrivent', async () => {
      const store = memoryStore({
        tst: { cards: [], fetchedAt: ilYaHuitJours, format: CARDS_FORMAT },
      });
      const fetchSetCards = vi.fn(() => Promise.resolve([gardee]));
      const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

      expect(fetchSetCards).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({ cards: [gardee], source: 'network' });
      expect(store.entries.tst?.cards).toEqual([gardee]);
    });

    it('une liste vide de plus de 7 jours qui revient vide est gardée à nouveau', async () => {
      const store = memoryStore({
        tst: { cards: [], fetchedAt: ilYaHuitJours, format: CARDS_FORMAT },
      });
      const result = await createLoadSetCards({
        catalog: { fetchSetCards: vide() },
        store,
        clock,
      })('tst');

      expect(result).toEqual({ cards: [], fetchedAt: maintenant, source: 'network' });
      expect(store.entries.tst?.fetchedAt).toEqual(maintenant);
    });

    it('une liste vide de plus de 7 jours ne cache pas un chargement échoué : l’erreur remonte', async () => {
      // Des fiches devenues illisibles, ou le réseau en panne : servir la liste vide gardée
      // montrerait une galerie vide, sans erreur, comme si l'extension n'avait pas de carte.
      const avant = { cards: [], fetchedAt: ilYaHuitJours, format: CARDS_FORMAT };
      const store = memoryStore({ tst: avant });
      const illisible = new Error('aucune fiche lisible');
      const fetchSetCards = vi.fn(() => Promise.reject(illisible));
      const onDeviceCards = vi.fn();
      const charger = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });

      await expect(charger('tst', { onDeviceCards })).rejects.toBe(illisible);
      expect(onDeviceCards).not.toHaveBeenCalled();
      // La liste vide reste sur l'appareil telle quelle, et l'extension est redemandée.
      expect(store.entries.tst).toBe(avant);
      await expect(charger('tst')).rejects.toBe(illisible);
      expect(fetchSetCards).toHaveBeenCalledTimes(2);
    });

    it('une liste vide d’un ancien format ne cache pas non plus l’échec, même récente', async () => {
      const store = memoryStore({
        tst: { cards: [], fetchedAt: new Date(maintenant.getTime() - JOUR), format: 7 },
      });
      const charger = createLoadSetCards({
        catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
        store,
        clock,
      });

      await expect(charger('tst')).rejects.toThrow('hors ligne');
    });

    it('une liste vide de moins de 7 jours reste servie sans appel, même si le réseau est en panne', async () => {
      const store = memoryStore({
        tst: { cards: [], fetchedAt: new Date(maintenant.getTime() - JOUR), format: CARDS_FORMAT },
      });
      const fetchSetCards = vi.fn(() => Promise.reject(new Error('hors ligne')));
      const charger = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });

      await expect(charger('tst')).resolves.toMatchObject({ cards: [], source: 'cache' });
      expect(fetchSetCards).not.toHaveBeenCalled();
    });
  });

  const sets = [
    makeSet({ code: 'tst' }),
    makeSet({ code: 'bon', parentSetCode: 'tst', setType: 'masterpiece' }),
  ];

  it('charge avec l’extension ses cartes bonus et le note dans le cache', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard()]));
    const store = memoryStore();
    const load = createLoadSetCards({
      catalog: { fetchSetCards },
      store,
      clock,
      listSets: () => Promise.resolve(sets),
    });
    await load('tst');

    expect(fetchSetCards).toHaveBeenCalledWith('tst', ['bon'], suivi);
    expect(store.entries.tst?.bonusSets).toEqual(['bon']);
  });

  it('renouvelle un cache récent écrit sans les cartes bonus', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant },
    });
    const load = createLoadSetCards({
      catalog: { fetchSetCards },
      store,
      clock,
      listSets: () => Promise.resolve(sets),
    });
    const result = await load('tst');

    expect(result.source).toBe('network');
    expect(result.cards[0]?.id).toBe('neuve');
  });

  it('hors ligne, sert ce cache incomplet avec sa vraie date', async () => {
    const hier = new Date(maintenant.getTime() - JOUR);
    const store = memoryStore({ tst: { cards: [makeCard()], fetchedAt: hier } });
    const load = createLoadSetCards({
      catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
      store,
      clock,
      listSets: () => Promise.resolve(sets),
    });
    const result = await load('tst');

    expect(result).toMatchObject({ source: 'stale-cache', fetchedAt: hier });
  });

  it('sans liste des extensions, charge l’extension seule', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard()]));
    const load = createLoadSetCards({
      catalog: { fetchSetCards },
      store: memoryStore(),
      clock,
      listSets: () => Promise.reject(new Error('hors ligne')),
    });
    await load('tst');

    expect(fetchSetCards).toHaveBeenCalledWith('tst', [], suivi);
  });

  it('renouvelle un cache récent d’un ancien format', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 1 },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(result.cards[0]?.id).toBe('neuve');
    expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
  });

  it('renouvelle un cache du format 3 : la marque « dans les boosters » a changé de sens', async () => {
    // Depuis le format 4, la marque d'une carte française vaut aussi celle de son impression
    // anglaise. Le cache est renouvelé au format courant (8 : voir plus bas).
    expect(CARDS_FORMAT).toBe(8);
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve', booster: true })]));
    const store = memoryStore({
      tst: {
        cards: [makeCard({ id: 'vieille', lang: 'fr', booster: false })],
        fetchedAt: maintenant,
        format: 3,
      },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ source: 'network', cards: [{ id: 'neuve', booster: true }] });
    expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
  });

  it('sert hors ligne un cache du format 3, faute de mieux', async () => {
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 3 },
    });
    const result = await createLoadSetCards({
      catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
      store,
      clock,
    })('tst');

    expect(result).toMatchObject({ source: 'stale-cache', cards: [{ id: 'vieille' }] });
  });

  it('renouvelle un cache du format 4 : les cartes gagnent leur cadre et ses effets', async () => {
    // Format 5 : de quoi reconnaître les impressions d'une même version (galerie). Le cache
    // est renouvelé au format courant (8 : voir plus bas).
    expect(CARDS_FORMAT).toBe(8);
    const fetchSetCards = vi.fn(() =>
      Promise.resolve([makeCard({ id: 'neuve', frame: '2015', frameEffects: ['showcase'] })]),
    );
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 4 },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      source: 'network',
      cards: [{ id: 'neuve', frame: '2015', frameEffects: ['showcase'] }],
    });
    expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
  });

  it('sert hors ligne un cache du format 4, faute de mieux', async () => {
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 4 },
    });
    const result = await createLoadSetCards({
      catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
      store,
      clock,
    })('tst');

    expect(result).toMatchObject({ source: 'stale-cache', cards: [{ id: 'vieille' }] });
  });

  it('renouvelle un cache du format 5 : les cartes gagnent leur grande image', async () => {
    // Format 6 : la grande image de Scryfall, pour les plus grands crans de la galerie. Le cache
    // est renouvelé au format courant (8 : voir plus bas).
    expect(CARDS_FORMAT).toBe(8);
    const images = {
      small: 'https://cards.example.test/small/c001.jpg',
      normal: 'https://cards.example.test/normal/c001.jpg',
      artCrop: 'https://cards.example.test/art_crop/c001.jpg',
    };
    const grande = 'https://cards.example.test/large/c001.jpg';
    const fetchSetCards = vi.fn(() =>
      Promise.resolve([makeCard({ id: 'neuve', images: { ...images, large: grande } })]),
    );
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille', images })], fetchedAt: maintenant, format: 5 },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      source: 'network',
      cards: [{ id: 'neuve', images: { large: grande } }],
    });
    expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
  });

  it('sert hors ligne un cache du format 5, faute de mieux', async () => {
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 5 },
    });
    const result = await createLoadSetCards({
      catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
      store,
      clock,
    })('tst');

    expect(result).toMatchObject({ source: 'stale-cache', cards: [{ id: 'vieille' }] });
  });

  it('renouvelle un cache du format 6 de la v0.5 : ses adresses sont encore celles des JPEG', async () => {
    // Format 7 : les images WebP du correctif 0.4.0-beta.2 et les champs de la v0.5 réunis. Le
    // cache est renouvelé au format courant (8 : voir plus bas).
    expect(CARDS_FORMAT).toBe(8);
    const jpeg = {
      small: 'https://cards.example.test/small/c001.jpg',
      normal: 'https://cards.example.test/normal/c001.jpg',
      large: 'https://cards.example.test/large/c001.jpg',
      artCrop: 'https://cards.example.test/art_crop/c001.jpg',
    };
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille', images: jpeg })], fetchedAt: maintenant, format: 6 },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(result.source).toBe('network');
    expect(result.cards[0]?.images?.large).toContain('/display/');
    expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
  });

  it('sert hors ligne un cache du format 6, faute de mieux', async () => {
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 6 },
    });
    const result = await createLoadSetCards({
      catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
      store,
      clock,
    })('tst');

    expect(result).toMatchObject({ source: 'stale-cache', cards: [{ id: 'vieille' }] });
  });

  it('renouvelle un cache du format 7 : ses caractéristiques étaient celles des fiches françaises', async () => {
    // Format 8 : l'illustration, le cadre, ses effets, la bordure et l'illustration intégrale
    // d'une carte française sont lus sur son impression anglaise. Au format 7, la fiche
    // française disait une bordure noire et aucun effet là où la carte est une vitrine sans
    // bordure : la galerie la montrait à côté de sa propre impression brillante.
    expect(CARDS_FORMAT).toBe(8);
    const fetchSetCards = vi.fn(() =>
      Promise.resolve([
        makeCard({
          id: 'neuve',
          lang: 'fr',
          borderColor: 'borderless',
          frameEffects: ['showcase'],
        }),
      ]),
    );
    const store = memoryStore({
      tst: {
        cards: [makeCard({ id: 'vieille', lang: 'fr', borderColor: 'black' })],
        fetchedAt: maintenant,
        format: 7,
      },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      source: 'network',
      cards: [{ id: 'neuve', borderColor: 'borderless', frameEffects: ['showcase'] }],
    });
    expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
  });

  it('sert hors ligne un cache du format 7, faute de mieux, et le dit ancien', async () => {
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'vieille' })], fetchedAt: maintenant, format: 7 },
    });
    const result = await createLoadSetCards({
      catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
      store,
      clock,
    })('tst');

    expect(result).toMatchObject({
      source: 'stale-cache',
      outdated: true,
      cards: [{ id: 'vieille' }],
    });
    expect(store.entries.tst?.format).toBe(7);
  });

  it('ne renouvelle pas un cache récent du format courant', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'gardee' })], fetchedAt: maintenant, format: CARDS_FORMAT },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).not.toHaveBeenCalled();
    expect(result.cards[0]?.id).toBe('gardee');
  });

  describe('avec `onDeviceCards` : les cartes de l’appareil remises tout de suite', () => {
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

    // Une carte gardée au format 5 : ni grande image, ni rien de ce qui est venu après.
    const ancienne = makeCard({
      id: 'vieille',
      images: {
        small: 'https://cards.example.test/small/c001.jpg',
        normal: 'https://cards.example.test/normal/c001.jpg',
        artCrop: 'https://cards.example.test/art_crop/c001.jpg',
      },
    });
    const hier = new Date(maintenant.getTime() - JOUR);

    it('remet les cartes d’un cache du format 5 avant le téléchargement, puis rend les fraîches', async () => {
      const reseau = differe<ReturnType<typeof makeCard>[]>();
      const fetchSetCards = vi.fn(() => reseau.promise);
      const store = memoryStore({ tst: { cards: [ancienne], fetchedAt: hier, format: 5 } });
      const onDeviceCards = vi.fn();
      const fini = vi.fn();
      const chargement = createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('TST', {
        onDeviceCards,
      });
      void chargement.then(fini);
      await unInstant();

      // Le réseau n'a pas répondu : les cartes de l'appareil sont déjà là, avec leur vraie date.
      expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({ cards: [ancienne], fetchedAt: hier });
      expect(fetchSetCards).toHaveBeenCalledTimes(1);
      expect(fini).not.toHaveBeenCalled();

      reseau.resolve([makeCard({ id: 'neuve' })]);
      await expect(chargement).resolves.toMatchObject({
        source: 'network',
        fetchedAt: maintenant,
        cards: [{ id: 'neuve' }],
      });
      expect(onDeviceCards).toHaveBeenCalledTimes(1);
      expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
    });

    it('n’attend pas la liste des extensions pour un cache trop vieux ou d’un ancien format', async () => {
      const liste = differe<ReturnType<typeof makeSet>[]>();
      for (const entry of [
        { cards: [ancienne], fetchedAt: maintenant, format: 5 },
        {
          cards: [ancienne],
          fetchedAt: new Date(maintenant.getTime() - 7 * JOUR),
          format: CARDS_FORMAT,
        },
      ]) {
        const onDeviceCards = vi.fn();
        const fetchSetCards = vi.fn(() => Promise.resolve([]));
        void createLoadSetCards({
          catalog: { fetchSetCards },
          store: memoryStore({ tst: entry }),
          clock,
          listSets: () => liste.promise,
        })('tst', { onDeviceCards });
        await unInstant();

        expect(onDeviceCards).toHaveBeenCalledTimes(1);
        expect(fetchSetCards).not.toHaveBeenCalled();
      }
    });

    it('remet des cartes à jour sans attendre la liste des extensions, puis rend les mêmes', async () => {
      // La liste des extensions a plus de 7 jours : elle attend le réseau, qui tarde.
      const liste = differe<ReturnType<typeof makeSet>[]>();
      const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
      const store = memoryStore({
        tst: { cards: [ancienne], fetchedAt: hier, format: CARDS_FORMAT, bonusSets: ['bon'] },
      });
      const onDeviceCards = vi.fn();
      const chargement = createLoadSetCards({
        catalog: { fetchSetCards },
        store,
        clock,
        listSets: () => liste.promise,
      })('tst', { onDeviceCards });
      await unInstant();

      // Les cartes de l'appareil sont remises tout de suite, sans rien télécharger.
      expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({ cards: [ancienne], fetchedAt: hier });
      expect(fetchSetCards).not.toHaveBeenCalled();

      // La liste arrive et confirme que rien ne manque : le résultat est le cache, tel quel.
      liste.resolve(sets);
      const result = await chargement;
      expect(result).toMatchObject({ source: 'cache', fetchedAt: hier });
      expect(result.cards).toBe(store.entries.tst?.cards);
      expect(fetchSetCards).not.toHaveBeenCalled();
      expect(onDeviceCards).toHaveBeenCalledTimes(1);
    });

    it('remet une seule fois un cache récent écrit sans ses cartes bonus, puis rend les fraîches', async () => {
      const liste = differe<ReturnType<typeof makeSet>[]>();
      const onDeviceCards = vi.fn();
      const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
      const store = memoryStore({
        tst: { cards: [ancienne], fetchedAt: hier, format: CARDS_FORMAT },
      });
      const chargement = createLoadSetCards({
        catalog: { fetchSetCards },
        store,
        clock,
        listSets: () => liste.promise,
      })('tst', { onDeviceCards });
      await unInstant();
      // Récent et du bon format : montré tout de suite ; périmé seulement si l'extension a des
      // cartes bonus, ce que seule la liste dira.
      expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({ cards: [ancienne], fetchedAt: hier });
      expect(fetchSetCards).not.toHaveBeenCalled();

      liste.resolve(sets);
      await expect(chargement).resolves.toMatchObject({
        source: 'network',
        cards: [{ id: 'neuve' }],
      });
      expect(fetchSetCards).toHaveBeenCalledExactlyOnceWith('tst', ['bon'], suivi);
      expect(onDeviceCards).toHaveBeenCalledTimes(1);
    });

    it('si le réseau échoue, rend ces mêmes cartes, avec leur vraie date', async () => {
      const store = memoryStore({ tst: { cards: [ancienne], fetchedAt: hier, format: 5 } });
      const montrees: unknown[] = [];
      const result = await createLoadSetCards({
        catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
        store,
        clock,
      })('tst', {
        onDeviceCards: ({ cards }) => {
          montrees.push(cards);
        },
      });

      expect(result).toMatchObject({ source: 'stale-cache', fetchedAt: hier });
      // La même liste, pas une copie : l'écran qui la montre déjà n'a rien à refaire.
      expect(result.cards).toBe(montrees[0]);
    });

    it('ne remet rien sans cache, ni d’un cache sans carte', async () => {
      const onDeviceCards = vi.fn();
      const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
      for (const store of [
        memoryStore(),
        memoryStore({ tst: { cards: [], fetchedAt: hier, format: 5 } }),
      ]) {
        const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })(
          'tst',
          { onDeviceCards },
        );
        expect(result.source).toBe('network');
      }
      // Une extension sans carte, à jour : rien à montrer d'avance, le résultat suffit.
      const vide = memoryStore({ tst: { cards: [], fetchedAt: hier, format: CARDS_FORMAT } });
      const servi = await createLoadSetCards({ catalog: { fetchSetCards }, store: vide, clock })(
        'tst',
        { onDeviceCards },
      );
      expect(servi).toMatchObject({ source: 'cache', cards: [] });
      expect(onDeviceCards).not.toHaveBeenCalled();
    });

    it('sans `onDeviceCards`, attend le réseau comme avant (boosters, extension gardée hors ligne)', async () => {
      const reseau = differe<ReturnType<typeof makeCard>[]>();
      const fini = vi.fn();
      const store = memoryStore({ tst: { cards: [ancienne], fetchedAt: hier, format: 5 } });
      const chargement = createLoadSetCards({
        catalog: { fetchSetCards: () => reseau.promise },
        store,
        clock,
      })('tst');
      void chargement.then(fini);
      await unInstant();
      expect(fini).not.toHaveBeenCalled();

      reseau.resolve([makeCard({ id: 'neuve', booster: true })]);
      // Jamais de tirage dans le cache périmé quand le réseau répond.
      await expect(chargement).resolves.toMatchObject({
        source: 'network',
        cards: [{ id: 'neuve' }],
      });
    });

    it('ne télécharge qu’une fois une extension demandée pendant son renouvellement', async () => {
      const reseau = differe<ReturnType<typeof makeCard>[]>();
      const fetchSetCards = vi.fn(() => reseau.promise);
      const store = memoryStore({ tst: { cards: [ancienne], fetchedAt: hier, format: 5 } });
      const load = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });

      // La galerie montre les cartes de l'appareil ; pendant qu'elles se renouvellent, on ouvre
      // des boosters (sans `onDeviceCards` : il lui faut les cartes fraîches).
      const galerie = load('tst', { onDeviceCards: vi.fn() });
      await unInstant();
      const boosters = load('tst');
      await unInstant();
      expect(fetchSetCards).toHaveBeenCalledTimes(1);

      reseau.resolve([makeCard({ id: 'neuve' })]);
      const attendu = { source: 'network', cards: [{ id: 'neuve' }] };
      await expect(galerie).resolves.toMatchObject(attendu);
      await expect(boosters).resolves.toMatchObject(attendu);

      // Le téléchargement fini, rien n'est retenu : un cache de nouveau périmé se renouvelle.
      const gardee = store.entries.tst;
      if (gardee) store.entries.tst = { ...gardee, format: 5 };
      await load('tst');
      expect(fetchSetCards).toHaveBeenCalledTimes(2);
    });

    it('partage aussi l’échec : chacun retombe sur les cartes de l’appareil', async () => {
      const reseau = differe<ReturnType<typeof makeCard>[]>();
      const fetchSetCards = vi.fn(() => reseau.promise);
      const store = memoryStore({ tst: { cards: [ancienne], fetchedAt: hier, format: 5 } });
      const load = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });
      const premier = load('tst');
      const second = load('tst');
      await unInstant();

      reseau.reject(new Error('hors ligne'));
      await expect(premier).resolves.toMatchObject({ source: 'stale-cache' });
      await expect(second).resolves.toMatchObject({ source: 'stale-cache' });
      expect(fetchSetCards).toHaveBeenCalledTimes(1);
      // L'échec non plus n'est pas retenu : le prochain chargement réessaie.
      await load('tst');
      expect(fetchSetCards).toHaveBeenCalledTimes(2);
    });

    it('un cache illisible ne bloque rien', async () => {
      const onDeviceCards = vi.fn();
      const store = memoryStore();
      store.read = () => Promise.reject(new Error('IndexedDB'));
      const result = await createLoadSetCards({
        catalog: { fetchSetCards: () => Promise.resolve([makeCard({ id: 'neuve' })]) },
        store,
        clock,
      })('tst', { onDeviceCards });

      expect(result.source).toBe('network');
      expect(onDeviceCards).not.toHaveBeenCalled();
    });

    describe('avec le correctif 0.4.0-beta.2 : format 7 et arrêt des appels après un 429', () => {
      // Une carte gardée au format 6 de la v0.5 : tous ses champs, mais des adresses JPEG.
      const jpeg = makeCard({
        id: 'ours',
        images: {
          small: 'https://cards.example.test/small/front/c/0/ours.jpg?1700000000',
          normal: 'https://cards.example.test/normal/front/c/0/ours.jpg?1700000000',
          large: 'https://cards.example.test/large/front/c/0/ours.jpg?1700000000',
          artCrop: 'https://cards.example.test/art_crop/front/c/0/ours.jpg?1700000000',
        },
      });
      const webp = makeCard({ id: 'ours' });
      /** L'erreur des adaptateurs quand les appels sont à l'arrêt : elle porte le délai à attendre. */
      const aLArret = () =>
        Object.assign(new Error('Appels à Scryfall à l’arrêt'), { retryAfterMs: 45_000 });

      it('remet tout de suite un cache du format 6, puis le renouvelle au format courant', async () => {
        expect(CARDS_FORMAT).toBe(8);
        const reseau = differe<ReturnType<typeof makeCard>[]>();
        const fetchSetCards = vi.fn(() => reseau.promise);
        // Récent : seul son format le rend périmé.
        const store = memoryStore({ tst: { cards: [jpeg], fetchedAt: hier, format: 6 } });
        const onDeviceCards = vi.fn();
        const chargement = createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst', {
          onDeviceCards,
        });
        await unInstant();

        // Les cartes de l'appareil, avec leurs adresses JPEG, sans attendre le réseau.
        expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({ cards: [jpeg], fetchedAt: hier });
        expect(fetchSetCards).toHaveBeenCalledTimes(1);

        reseau.resolve([webp]);
        const result = await chargement;
        expect(result).toEqual({ source: 'network', fetchedAt: maintenant, cards: [webp] });
        expect(result.cards[0]?.images?.small).toContain('/thumb/');
        expect(store.entries.tst).toMatchObject({ format: CARDS_FORMAT, cards: [webp] });
      });

      it('pendant l’arrêt, le renouvellement rend les cartes déjà remises au lieu d’échouer', async () => {
        const fetchSetCards = vi.fn(() => Promise.reject(aLArret()));
        const store = memoryStore({ tst: { cards: [jpeg], fetchedAt: hier, format: 6 } });
        const montrees: unknown[] = [];
        const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })(
          'tst',
          {
            onDeviceCards: ({ cards }) => {
              montrees.push(cards);
            },
          },
        );

        // Les mêmes cartes, leur vraie date, et la marque « ancien format » du correctif.
        expect(result).toEqual({
          source: 'stale-cache',
          fetchedAt: hier,
          cards: [jpeg],
          outdated: true,
        });
        expect(result.cards).toBe(montrees[0]);
        expect(montrees).toHaveLength(1);
        // Rien n'est réécrit : le cache reste à renouveler une fois l'arrêt fini.
        expect(store.entries.tst).toMatchObject({ format: 6, cards: [jpeg] });
      });

      it('pendant l’arrêt, un cache au format courant trop vieux reste servi, sans marque « ancien format »', async () => {
        const vieux = new Date(maintenant.getTime() - 8 * JOUR);
        const store = memoryStore({
          tst: { cards: [webp], fetchedAt: vieux, format: CARDS_FORMAT },
        });
        const onDeviceCards = vi.fn();
        const result = await createLoadSetCards({
          catalog: { fetchSetCards: () => Promise.reject(aLArret()) },
          store,
          clock,
        })('tst', { onDeviceCards });

        expect(result).toEqual({ source: 'stale-cache', fetchedAt: vieux, cards: [webp] });
        expect(onDeviceCards).toHaveBeenCalledTimes(1);
      });

      it('la liste des extensions à l’arrêt elle aussi : les cartes et leurs bonus restent, rien n’est réécrit', async () => {
        const bonus = makeCard({ id: 'bonus', set: 'bon' });
        const gardee = { cards: [webp, bonus], fetchedAt: hier, format: CARDS_FORMAT };
        const store = memoryStore({ tst: { ...gardee, bonusSets: ['bon'] } });
        const write = vi.spyOn(store, 'write');
        const onDeviceCards = vi.fn();
        const result = await createLoadSetCards({
          catalog: { fetchSetCards: () => Promise.reject(aLArret()) },
          store,
          clock,
          listSets: () => Promise.reject(aLArret()),
        })('tst', { onDeviceCards });

        expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({
          cards: [webp, bonus],
          fetchedAt: hier,
        });
        expect(result).toEqual({ source: 'stale-cache', fetchedAt: hier, cards: [webp, bonus] });
        expect(write).not.toHaveBeenCalled();
      });

      it('l’arrêt fini, le chargement suivant renouvelle le cache', async () => {
        const fetchSetCards = vi
          .fn<() => Promise<ReturnType<typeof makeCard>[]>>()
          .mockRejectedValueOnce(aLArret())
          .mockResolvedValueOnce([webp]);
        const store = memoryStore({ tst: { cards: [jpeg], fetchedAt: hier, format: 6 } });
        const load = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });

        await expect(load('tst', { onDeviceCards: vi.fn() })).resolves.toMatchObject({
          source: 'stale-cache',
          outdated: true,
        });
        const onDeviceCards = vi.fn();
        const result = await load('tst', { onDeviceCards });

        // Toujours montrées d'abord, puis remplacées : plus de marque « ancien format ».
        expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({ cards: [jpeg], fetchedAt: hier });
        expect(result).toEqual({ source: 'network', fetchedAt: maintenant, cards: [webp] });
        expect(store.entries.tst?.format).toBe(CARDS_FORMAT);
      });

      it('sans carte sur l’appareil, l’arrêt remonte à l’appelant, qui dira de patienter', async () => {
        const erreur = aLArret();
        const onDeviceCards = vi.fn();
        await expect(
          createLoadSetCards({
            catalog: { fetchSetCards: () => Promise.reject(erreur) },
            store: memoryStore(),
            clock,
          })('tst', { onDeviceCards }),
        ).rejects.toBe(erreur);
        expect(onDeviceCards).not.toHaveBeenCalled();
      });
    });
  });

  describe('cartes gardées par la 0.4.0-beta.1 (format 2, adresses des images JPEG)', () => {
    const jpeg = makeCard({
      id: 'ours',
      images: {
        small: 'https://cards.example.test/small/front/c/0/ours.jpg?1700000000',
        normal: 'https://cards.example.test/normal/front/c/0/ours.jpg?1700000000',
        artCrop: 'https://cards.example.test/art_crop/front/c/0/ours.jpg?1700000000',
      },
    });
    const webp = makeCard({ id: 'ours' });
    const hier = new Date(maintenant.getTime() - JOUR);
    const cacheBeta1 = () => memoryStore({ tst: { cards: [jpeg], fetchedAt: hier, format: 2 } });

    it('le format des cartes a dépassé celui du correctif (3) et ceux de la v0.5 (jusqu’à 7)', () => {
      expect(CARDS_FORMAT).toBe(8);
    });

    it('en ligne, recharge les cartes même si le cache a moins de 7 jours', async () => {
      const store = cacheBeta1();
      const fetchSetCards = vi.fn(() => Promise.resolve([webp]));
      const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

      expect(fetchSetCards).toHaveBeenCalledOnce();
      expect(result).toEqual({ source: 'network', fetchedAt: maintenant, cards: [webp] });
      expect(result.cards[0]?.images?.small).toContain('/thumb/');
      expect(store.entries.tst).toMatchObject({ format: CARDS_FORMAT, cards: [webp] });
    });

    it('hors ligne, sert les cartes gardées telles quelles, avec leur vraie date', async () => {
      const store = cacheBeta1();
      const load = createLoadSetCards({
        catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
        store,
        clock,
      });
      const result = await load('tst');

      expect(result).toEqual({
        source: 'stale-cache',
        fetchedAt: hier,
        cards: [jpeg],
        outdated: true,
      });
      // Rien n'est réécrit : l'appareil garde ce qu'il a.
      expect(store.entries.tst).toMatchObject({ format: 2, cards: [jpeg] });
    });

    it('un cache au format courant servi hors ligne, même vieux, n’est pas « ancien »', async () => {
      const store = memoryStore({
        tst: {
          cards: [webp],
          fetchedAt: new Date(maintenant.getTime() - 30 * JOUR),
          format: CARDS_FORMAT,
        },
      });
      const load = createLoadSetCards({
        catalog: { fetchSetCards: () => Promise.reject(new Error('hors ligne')) },
        store,
        clock,
      });

      expect(await load('tst')).not.toHaveProperty('outdated');
    });

    it('une fois à jour, ne recharge plus avant 7 jours', async () => {
      const store = cacheBeta1();
      const fetchSetCards = vi.fn(() => Promise.resolve([webp]));
      const load = createLoadSetCards({ catalog: { fetchSetCards }, store, clock });
      await load('tst');
      const result = await load('tst');

      expect(result.source).toBe('cache');
      expect(fetchSetCards).toHaveBeenCalledOnce();
    });
  });
});
