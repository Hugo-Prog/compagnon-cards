import { describe, expect, it, vi } from 'vitest';
import {
  CARDS_FORMAT,
  createLoadSetCards,
  type DeviceSetCards,
} from '../../application/cards/load-set-cards';
import type { CachedCards, CardStore } from '../../application/ports/card-store';
import { mustRetryLater } from '../../application/shared/retry-later';
import { makeCard } from '../../test/fixtures';
import { fakeList, fakeScryfallCard, jsonResponse } from '../../test/scryfall-fakes';
import { virtualScheduler } from '../../test/virtual-scheduler';
import type { PauseStore } from './request-queue';
import { ScryfallCardCatalog } from './scryfall-card-catalog';
import { ScryfallClient } from './scryfall-client';

/**
 * La rencontre de deux règles, avec la vraie file d'attente : les cartes de l'appareil sont
 * montrées tout de suite et renouvelées en arrière-plan, et une réponse 429 met tous les
 * appels à Scryfall à l'arrêt. Le renouvellement doit respecter l'arrêt (rien n'est envoyé)
 * sans retirer les cartes déjà montrées.
 */
describe('renouvellement des cartes en arrière-plan pendant un arrêt des appels à Scryfall', () => {
  const DEPART = Date.parse('2026-12-23T10:00:00Z');
  const hier = new Date(DEPART - 24 * 60 * 60 * 1000);
  // Une carte gardée au format 6 de la v0.5 : des adresses JPEG.
  const gardee = makeCard({
    id: 'gardee',
    images: {
      small: 'https://cards.example.test/small/front/c/0/c001.jpg?1700000000',
      normal: 'https://cards.example.test/normal/front/c/0/c001.jpg?1700000000',
      large: 'https://cards.example.test/large/front/c/0/c001.jpg?1700000000',
      artCrop: 'https://cards.example.test/art_crop/front/c/0/c001.jpg?1700000000',
    },
  });
  const tropDeRequetes = () =>
    new Response(JSON.stringify({ object: 'error', status: 429, code: 'rate_limited' }), {
      status: 429,
      headers: { 'Retry-After': '40' },
    });
  const aucuneCarte = () => jsonResponse({ object: 'error', status: 404, code: 'not_found' }, 404);

  /** Le chargement des cartes branché sur le vrai client, la vraie file et un faux `fetch`. */
  function setup(entry: CachedCards | null, responses: Response[], pauseStore?: PauseStore) {
    const scheduler = virtualScheduler(DEPART);
    const journal: string[] = [];
    const fetchFn = vi.fn<typeof fetch>(() => {
      journal.push('requête');
      const response = responses.shift();
      return response ? Promise.resolve(response) : Promise.reject(new Error('réponse manquante'));
    });
    const client = new ScryfallClient({
      fetchFn,
      scheduler,
      ...(pauseStore ? { pauseStore } : {}),
    });
    let cache = entry;
    const store: CardStore = {
      read: () => Promise.resolve(cache),
      list: () => Promise.resolve([]),
      write: (_code, nouvelle) => {
        cache = nouvelle;
        return Promise.resolve();
      },
      readAll: () => Promise.resolve(cache?.cards ?? []),
    };
    const load = createLoadSetCards({
      catalog: new ScryfallCardCatalog(client),
      store,
      clock: { now: () => new Date(scheduler.now()) },
    });
    const onDeviceCards = (device: DeviceSetCards) => {
      journal.push(`appareil : ${device.cards.map((card) => card.id).join(', ')}`);
    };
    return { load, onDeviceCards, fetchFn, scheduler, journal, cache: () => cache };
  }

  it('un 429 au milieu du téléchargement : les cartes montrées restent, plus rien ne part avant la fin de l’arrêt', async () => {
    const { load, onDeviceCards, fetchFn, scheduler, journal, cache } = setup(
      { cards: [gardee], fetchedAt: hier, format: 6 },
      [
        // Première page des impressions anglaises, puis le 429 sur la seconde.
        jsonResponse(
          fakeList(
            [fakeScryfallCard({ id: 'neuve-1', collector_number: '1' })],
            'https://api.scryfall.com/cards/search?page=2&q=set%3Atst',
          ),
        ),
        tropDeRequetes(),
        // Après l'arrêt, seule la suite est redemandée : la seconde page des anglaises, puis
        // les françaises (aucune).
        jsonResponse(fakeList([fakeScryfallCard({ id: 'neuve-2', collector_number: '2' })])),
        aucuneCarte(),
      ],
    );

    const result = await load('tst', { onDeviceCards });

    // Montrées avant la première requête, puis rendues telles quelles faute de mieux.
    expect(journal).toEqual(['appareil : gardee', 'requête', 'requête']);
    expect(result).toEqual({
      source: 'stale-cache',
      fetchedAt: hier,
      cards: [gardee],
      outdated: true,
    });
    // Un téléchargement à moitié fait n'est pas gardé.
    expect(cache()).toMatchObject({ format: 6, cards: [gardee] });

    // Pendant l'arrêt (40 secondes demandées) : toujours les cartes de l'appareil, sans requête.
    await scheduler.sleep(39_000);
    await expect(load('tst', { onDeviceCards })).resolves.toMatchObject({
      source: 'stale-cache',
      cards: [gardee],
    });
    await expect(load('tst')).resolves.toMatchObject({ source: 'stale-cache', outdated: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);

    // L'arrêt fini, le chargement suivant renouvelle le cache au format courant, sans
    // redemander la page déjà reçue.
    await scheduler.sleep(1_000);
    const renouvele = await load('tst', { onDeviceCards });
    expect(renouvele).toMatchObject({
      source: 'network',
      cards: [{ id: 'neuve-1' }, { id: 'neuve-2' }],
    });
    expect(renouvele).not.toHaveProperty('outdated');
    expect(renouvele.cards[0]?.images?.small).toContain('/thumb/');
    expect(cache()?.format).toBe(CARDS_FORMAT);
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });

  it('un arrêt gardé par un autre onglet : les cartes de l’appareil sont montrées, aucune requête ne part', async () => {
    const pauseStore: PauseStore = { read: () => DEPART + 30_000, write: () => undefined };
    const { load, onDeviceCards, fetchFn, journal } = setup(
      { cards: [gardee], fetchedAt: hier, format: 6 },
      [],
      pauseStore,
    );

    const result = await load('tst', { onDeviceCards });

    expect(journal).toEqual(['appareil : gardee']);
    expect(result).toMatchObject({ source: 'stale-cache', cards: [gardee], outdated: true });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('le même arrêt, sans carte sur l’appareil : l’erreur dit de réessayer plus tard', async () => {
    const pauseStore: PauseStore = { read: () => DEPART + 30_000, write: () => undefined };
    const { load, onDeviceCards, fetchFn, journal } = setup(null, [], pauseStore);

    const erreur: unknown = await load('tst', { onDeviceCards }).catch((e: unknown) => e);

    expect(mustRetryLater(erreur)).toBe(true);
    expect(erreur).toMatchObject({ kind: 'paused', retryAfterMs: 30_000 });
    expect(journal).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
