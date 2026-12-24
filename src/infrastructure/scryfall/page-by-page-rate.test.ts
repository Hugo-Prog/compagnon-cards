import { describe, expect, it, vi } from 'vitest';
import {
  CARDS_FORMAT,
  createLoadSetCards,
  type SetCardsLoading,
} from '../../application/cards/load-set-cards';
import type { CachedCards, CardStore } from '../../application/ports/card-store';
import { makeCard } from '../../test/fixtures';
import {
  fakeFrenchCard,
  fakeScryfallCard,
  fakeSearch,
  jsonResponse,
  type FakeSetPrints,
} from '../../test/scryfall-fakes';
import { virtualScheduler } from '../../test/virtual-scheduler';
import { SCRYFALL_SEARCH_INTERVAL_MS } from './request-queue';
import { ScryfallCardCatalog } from './scryfall-card-catalog';
import { SCRYFALL_ACCEPT, ScryfallClient } from './scryfall-client';

/*
 * Le chargement au fil des pages ne change rien aux règles de Scryfall. Avec le vrai client et
 * la vraie file d'attente, une horloge simulée et un faux `fetch` : une seule requête à la
 * fois, 600 ms entre deux départs de recherche, les en-têtes, l'arrêt complet après un 429 ou
 * une requête sans réponse, et aucun nouvel essai automatique.
 */
describe('chargement au fil des pages : les règles de Scryfall sont intactes', () => {
  const DEPART = Date.parse('2026-12-24T09:00:00Z');
  /** Temps que met une réponse à arriver, en millisecondes simulées. */
  const LATENCE = 200;

  const cartes = (set: string, lang: 'en' | 'fr', nombre: number) =>
    Array.from({ length: nombre }, (_, i) =>
      (lang === 'fr' ? fakeFrenchCard : fakeScryfallCard)({
        set,
        collector_number: String(i + 1),
        id: `${set}-${lang}-${String(i + 1)}`,
        oracle_id: `${set}-oracle-${String(i + 1)}`,
      }),
    );
  // Trois pages de deux en anglais, deux en français.
  const aaa: FakeSetPrints = { english: cartes('aaa', 'en', 5), french: cartes('aaa', 'fr', 4) };
  const bbb: FakeSetPrints = { english: cartes('bbb', 'en', 4), french: cartes('bbb', 'fr', 2) };

  /** Une réponse à servir une fois à la place de la n-ième requête (la première porte le n° 1). */
  type Imprevu = Record<number, () => Response | Promise<Response>>;

  function installer(imprevus: Imprevu = {}) {
    const scheduler = virtualScheduler(DEPART);
    const servir = fakeSearch({ aaa, bbb }, 2);
    /** Chaque requête partie : son adresse, son départ et sa fin, en millisecondes simulées. */
    const requetes: { url: URL; depart: number; fin: number; entetes: HeadersInit | undefined }[] =
      [];
    let enCours = 0;
    let plusEnCours = 0;
    const fetchFn = vi.fn<typeof fetch>(async (input, init) => {
      enCours += 1;
      plusEnCours = Math.max(plusEnCours, enCours);
      const requete = {
        url: new URL(input as string),
        depart: scheduler.now(),
        fin: Number.NaN,
        entetes: init?.headers,
      };
      requetes.push(requete);
      // La réponse met du temps : une autre requête aurait tout loisir de partir entre-temps.
      await scheduler.sleep(LATENCE);
      await Promise.resolve();
      requete.fin = scheduler.now();
      enCours -= 1;
      const imprevu = imprevus[requetes.length];
      if (imprevu) return imprevu();
      const { status, body } = servir(requete.url.href);
      return jsonResponse(body, status);
    });
    const entrees: Record<string, CachedCards> = {};
    const ecritures: string[] = [];
    const store: CardStore = {
      read: (code) => Promise.resolve(entrees[code] ?? null),
      list: () => Promise.resolve([]),
      write: (code, entree) => {
        ecritures.push(`${code} : ${String(entree.cards.length)} cartes`);
        entrees[code] = entree;
        return Promise.resolve();
      },
      readAll: () => Promise.resolve([]),
    };
    const load = createLoadSetCards({
      catalog: new ScryfallCardCatalog(new ScryfallClient({ fetchFn, scheduler }), () =>
        scheduler.now(),
      ),
      store,
      clock: { now: () => new Date(scheduler.now()) },
    });
    const pages = () =>
      requetes.map(({ url }) => {
        const q = url.searchParams.get('q') ?? '';
        return `${/set:(\w+)/.exec(q)?.[1] ?? '?'} ${q.includes('lang:fr') ? 'fr' : 'en'} ${url.searchParams.get('page') ?? '1'}`;
      });
    const ecarts = () => requetes.slice(1).map((r, i) => r.depart - (requetes[i]?.depart ?? 0));
    return {
      load,
      scheduler,
      fetchFn,
      requetes,
      pages,
      ecarts,
      entrees,
      ecritures,
      plusEnCours: () => plusEnCours,
    };
  }

  const tropDeRequetes = () =>
    new Response(JSON.stringify({ object: 'error', status: 429, code: 'rate_limited' }), {
      status: 429,
      headers: { 'Retry-After': '40' },
    });

  it('une extension de plusieurs pages, suivie page par page : une requête à la fois, 600 ms entre deux départs', async () => {
    const { load, requetes, pages, ecarts, plusEnCours } = installer();
    const suivis: SetCardsLoading[] = [];

    const resultat = await load('aaa', { onProgress: (loading) => suivis.push(loading) });

    expect(pages()).toEqual(['aaa en 1', 'aaa en 2', 'aaa en 3', 'aaa fr 1', 'aaa fr 2']);
    // Chaque départ suit le précédent d'au moins 600 ms, y compris d'une recherche à l'autre.
    expect(ecarts()).toEqual([600, 600, 600, 600]);
    expect(Math.min(...ecarts())).toBeGreaterThanOrEqual(SCRYFALL_SEARCH_INTERVAL_MS);
    // Jamais deux requêtes en même temps : chacune finit avant que la suivante parte.
    expect(plusEnCours()).toBe(1);
    for (const [i, requete] of requetes.entries()) {
      expect(requete.fin).toBeLessThanOrEqual(requetes[i + 1]?.depart ?? Infinity);
      expect(requete.entetes).toEqual({ Accept: SCRYFALL_ACCEPT });
    }
    // Suivre le téléchargement n'ajoute aucune requête : une par page, pas une de plus.
    expect(suivis.map((s) => s.progress.state)).toEqual([
      'running',
      'running',
      'running',
      'running',
      'running',
      'running',
      'done',
    ]);
    expect(resultat.cards).toHaveLength(5);
    expect(resultat.source).toBe('network');
  });

  it('deux extensions demandées l’une après l’autre sans attendre : leurs requêtes passent une à une, sans se mêler', async () => {
    const { load, pages, ecarts, plusEnCours, ecritures } = installer();
    const recues: Record<string, Set<string>> = { aaa: new Set(), bbb: new Set() };
    const suivre = (code: string) => (loading: SetCardsLoading) => {
      for (const card of loading.cards ?? []) recues[code]?.add(card.set);
    };

    // L'écran de « aaa » est quitté pour « bbb » en plein téléchargement.
    const [a, b] = await Promise.all([
      load('aaa', { onProgress: suivre('aaa') }),
      load('bbb', { onProgress: suivre('bbb') }),
    ]);

    // Une file, une requête à la fois : les deux téléchargements avancent tour à tour.
    expect(pages()).toEqual([
      'aaa en 1',
      'bbb en 1',
      'aaa en 2',
      'bbb en 2',
      'aaa en 3',
      'bbb fr 1',
      'aaa fr 1',
      'aaa fr 2',
    ]);
    expect(Math.min(...ecarts())).toBeGreaterThanOrEqual(SCRYFALL_SEARCH_INTERVAL_MS);
    expect(plusEnCours()).toBe(1);
    // Aucune carte d'une extension dans l'autre, ni en route ni à la fin.
    expect([...(recues.aaa ?? [])]).toEqual(['aaa']);
    expect([...(recues.bbb ?? [])]).toEqual(['bbb']);
    expect(new Set(a.cards.map((c) => c.set))).toEqual(new Set(['aaa']));
    expect(new Set(b.cards.map((c) => c.set))).toEqual(new Set(['bbb']));
    // Les deux vont jusqu'au cache, complètes.
    expect(ecritures.sort()).toEqual(['aaa : 5 cartes', 'bbb : 4 cartes']);
  });

  it('un 429 en route : plus rien ne part, aucun nouvel essai automatique, puis seule la suite est redemandée', async () => {
    const { load, scheduler, fetchFn, pages, ecarts, entrees, ecritures } = installer({
      3: tropDeRequetes,
    });
    const suivis: SetCardsLoading[] = [];
    const onProgress = (loading: SetCardsLoading) => suivis.push(loading);

    const erreur: unknown = await load('aaa', { onProgress }).catch((e: unknown) => e);

    expect(erreur).toMatchObject({ kind: 'http', status: 429, retryAfterMs: 40_000 });
    expect(pages()).toEqual(['aaa en 1', 'aaa en 2', 'aaa en 3']);
    // L'état dit l'arrêt, et les cartes des deux pages reçues restent à qui les montrait.
    expect(suivis.at(-1)?.progress).toMatchObject({ state: 'stopped', stage: 'english' });
    expect(suivis.at(-1)?.cards?.map((c) => c.id)).toEqual([
      'aaa-en-1',
      'aaa-en-2',
      'aaa-en-3',
      'aaa-en-4',
    ]);
    // Rien n'est entré dans le cache : une demi-liste n'est jamais gardée.
    expect(entrees).toEqual({});
    expect(ecritures).toEqual([]);

    // Le temps passe : aucun nouvel essai ne part de lui-même.
    await scheduler.sleep(39_000);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    // Redemander pendant l'arrêt : refus immédiat, sans requête, et rien n'est perdu.
    await expect(load('aaa', { onProgress })).rejects.toMatchObject({ kind: 'paused' });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(suivis.at(-1)?.cards).toHaveLength(4);

    // L'arrêt fini, « Réessayer » : la page refusée et les suivantes, pas les deux premières.
    await scheduler.sleep(1_000);
    const resultat = await load('aaa', { onProgress });
    expect(pages().slice(3)).toEqual(['aaa en 3', 'aaa fr 1', 'aaa fr 2']);
    expect(Math.min(...ecarts())).toBeGreaterThanOrEqual(SCRYFALL_SEARCH_INTERVAL_MS);
    expect(resultat.cards.map((c) => c.id)).toEqual([
      'aaa-fr-1',
      'aaa-fr-2',
      'aaa-fr-3',
      'aaa-fr-4',
      'aaa-en-5',
    ]);
    // Le cache ne reçoit que la liste complète, une seule fois.
    expect(ecritures).toEqual(['aaa : 5 cartes']);
    expect(entrees.aaa).toMatchObject({ format: CARDS_FORMAT });
  });

  it('une requête sans réponse en route : arrêt de 60 secondes, les cartes reçues restent, le cache valide n’est pas touché', async () => {
    const { load, scheduler, fetchFn, entrees, ecritures } = installer({
      4: () => Promise.reject(new TypeError('Failed to fetch')),
    });
    // Un cache périmé (8 jours) mais complet : il doit rester tel quel.
    const gardee: CachedCards = {
      cards: [makeCard({ id: 'aaa-gardee', set: 'aaa' })],
      fetchedAt: new Date(DEPART - 8 * 24 * 3_600_000),
      format: CARDS_FORMAT,
    };
    entrees.aaa = gardee;
    const suivis: SetCardsLoading[] = [];

    const resultat = await load('aaa', { onProgress: (loading) => suivis.push(loading) });

    // Arrêté pendant les françaises : les cartes de l'appareil sont servies faute de mieux.
    expect(resultat).toMatchObject({ source: 'stale-cache', cards: [{ id: 'aaa-gardee' }] });
    expect(suivis.at(-1)?.progress).toMatchObject({
      state: 'stopped',
      stage: 'french',
      english: { status: 'done', cardsReceived: 5 },
    });
    // L'appareil avait ses cartes : aucune liste partielle n'est remise à leur place.
    expect(suivis.every((s) => s.cards === undefined)).toBe(true);
    expect(entrees.aaa).toBe(gardee);
    expect(ecritures).toEqual([]);

    // 60 secondes d'arrêt : rien ne part avant.
    await scheduler.sleep(59_000);
    await expect(load('aaa')).resolves.toMatchObject({ source: 'stale-cache' });
    expect(fetchFn).toHaveBeenCalledTimes(4);
    await scheduler.sleep(1_000);
    await expect(load('aaa')).resolves.toMatchObject({ source: 'network' });
    // Seule la suite a été redemandée : les deux pages françaises.
    expect(fetchFn).toHaveBeenCalledTimes(6);
    expect(ecritures).toEqual(['aaa : 5 cartes']);
  });
});
