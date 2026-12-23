import { describe, expect, it, vi } from 'vitest';
import { makeCard, makeSet } from '../../test/fixtures';
import type { CachedCards, CardStore } from '../ports/card-store';
import { CARDS_FORMAT, createLoadSetCards } from './load-set-cards';

const JOUR = 24 * 60 * 60 * 1000;
const maintenant = new Date('2026-12-10T12:00:00Z');
const clock = { now: () => maintenant };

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

    expect(fetchSetCards).toHaveBeenCalledWith('tst', []);
    expect(result).toMatchObject({ source: 'network', fetchedAt: maintenant });
    expect(store.entries.tst?.cards).toHaveLength(1);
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
      tst: { cards: [], fetchedAt: new Date(maintenant.getTime() - 2 * JOUR) },
    });
    const catalog = { fetchSetCards: () => Promise.resolve([makeCard()]) };
    const result = await createLoadSetCards({ catalog, store, clock, maxAgeMs: JOUR })('tst');
    expect(result.source).toBe('network');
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

    expect(fetchSetCards).toHaveBeenCalledWith('tst', ['bon']);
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
    const fetchSetCards = vi.fn(() => Promise.resolve([]));
    const load = createLoadSetCards({
      catalog: { fetchSetCards },
      store: memoryStore(),
      clock,
      listSets: () => Promise.reject(new Error('hors ligne')),
    });
    await load('tst');

    expect(fetchSetCards).toHaveBeenCalledWith('tst', []);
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
    // anglaise. Le cache est renouvelé au format courant (7 : voir plus bas).
    expect(CARDS_FORMAT).toBe(7);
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
    // est renouvelé au format courant (7 : voir plus bas).
    expect(CARDS_FORMAT).toBe(7);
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
    // est renouvelé au format courant (7 : voir plus bas).
    expect(CARDS_FORMAT).toBe(7);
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
    // Format 7 : les images WebP du correctif 0.4.0-beta.2 et les champs de la v0.5 réunis.
    expect(CARDS_FORMAT).toBe(7);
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

  it('ne renouvelle pas un cache récent du format courant', async () => {
    const fetchSetCards = vi.fn(() => Promise.resolve([makeCard({ id: 'neuve' })]));
    const store = memoryStore({
      tst: { cards: [makeCard({ id: 'gardee' })], fetchedAt: maintenant, format: CARDS_FORMAT },
    });
    const result = await createLoadSetCards({ catalog: { fetchSetCards }, store, clock })('tst');

    expect(fetchSetCards).not.toHaveBeenCalled();
    expect(result.cards[0]?.id).toBe('gardee');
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

    it('le format des cartes a dépassé celui du correctif (3) et ceux de la v0.5 (jusqu’à 6)', () => {
      expect(CARDS_FORMAT).toBe(7);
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
