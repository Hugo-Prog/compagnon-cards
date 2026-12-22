import { describe, expect, it, vi } from 'vitest';
import { mustRetryLater } from '../../application/shared/retry-later';
import { jsonResponse } from '../../test/scryfall-fakes';
import { virtualScheduler } from '../../test/virtual-scheduler';
import { MAX_PAUSE_MS, RequestQueue, type PauseStore } from './request-queue';
import {
  PAUSE_AFTER_429_MS,
  PAUSE_WITHOUT_RETRY_AFTER_MS,
  SCRYFALL_ACCEPT,
  ScryfallClient,
} from './scryfall-client';
import { ScryfallError } from './scryfall-error';

/** Construit un client branché sur un faux `fetch` et une horloge virtuelle. */
function setup(...responses: (Response | Error)[]) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const r of responses) {
    if (r instanceof Error) fetchFn.mockRejectedValueOnce(r);
    else fetchFn.mockResolvedValueOnce(r);
  }
  const scheduler = virtualScheduler();
  const queue = new RequestQueue(100, scheduler);
  const client = new ScryfallClient({
    fetchFn,
    scheduler,
    queue,
    userAgent: 'CompagnonCards/test',
  });
  return { client, fetchFn, scheduler };
}

/** En-têtes envoyés lors de l'appel n° `index` au faux `fetch`. */
function headersOf(fetchFn: ReturnType<typeof vi.fn<typeof fetch>>, index = 0) {
  return new Headers(fetchFn.mock.calls[index]?.[1]?.headers);
}

/** Réponse 429 fictive, avec ou sans en-tête `Retry-After`. */
function tooManyRequests(retryAfter?: string): Response {
  return new Response(JSON.stringify({ object: 'error', status: 429, code: 'rate_limited' }), {
    status: 429,
    headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter },
  });
}

/**
 * Client sur une horloge virtuelle qui part de `start` ; `departs` note l'instant et
 * l'adresse de chaque requête réellement envoyée.
 */
function timedSetup(responses: Response[], start = 0) {
  const scheduler = virtualScheduler(start);
  const departs: { at: number; path: string }[] = [];
  const fetchFn = vi.fn<typeof fetch>((input) => {
    // Le client appelle toujours `fetch` avec une adresse en texte.
    const url = typeof input === 'string' ? input : '';
    departs.push({ at: scheduler.now() - start, path: new URL(url).pathname });
    const response = responses.shift();
    return response ? Promise.resolve(response) : Promise.reject(new Error('réponse manquante'));
  });
  const client = new ScryfallClient({ fetchFn, scheduler });
  return { client, departs, scheduler };
}

async function captureError(promise: Promise<unknown>): Promise<ScryfallError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ScryfallError);
  return error as ScryfallError;
}

describe('ScryfallClient', () => {
  it('envoie les en-têtes Accept et User-Agent vers l’API Scryfall', async () => {
    const { client, fetchFn } = setup(jsonResponse({ ok: true }));

    await expect(client.getJson('/sets')).resolves.toEqual({ ok: true });

    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://api.scryfall.com/sets');
    expect(headersOf(fetchFn).get('Accept')).toBe(SCRYFALL_ACCEPT);
    expect(headersOf(fetchFn).get('User-Agent')).toBe('CompagnonCards/test');
  });

  it("n'envoie pas de User-Agent s'il n'est pas fourni (cas du navigateur)", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}));
    const client = new ScryfallClient({ fetchFn, queue: new RequestQueue(0) });

    await client.getJson('/sets');
    expect(headersOf(fetchFn).has('User-Agent')).toBe(false);
  });

  it('accepte une adresse complète de l’API (pagination)', async () => {
    const { client, fetchFn } = setup(jsonResponse({}));
    await client.getJson('https://api.scryfall.com/sets?page=2');
    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://api.scryfall.com/sets?page=2');
  });

  it('refuse une adresse hors de l’API Scryfall', async () => {
    const { client, fetchFn } = setup();
    const error = await captureError(client.getJson('https://ailleurs.example/sets'));
    expect(error.kind).toBe('invalid-response');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  describe('débit par méthode', () => {
    it('espace les recherches de cartes de 600 ms, pagination comprise', async () => {
      const { client, departs } = timedSetup([
        jsonResponse({}),
        jsonResponse({}),
        jsonResponse({}),
      ]);

      await client.getJson('/cards/search?q=set%3Atst');
      await client.getJson('https://api.scryfall.com/cards/search?q=set%3Atst&page=2');
      await client.getJson('/cards/search?q=set%3Atst+lang%3Afr');

      expect(departs.map((d) => d.at)).toEqual([0, 600, 1_200]);
    });

    it('applique aussi 600 ms à named, random et collection', async () => {
      const { client, departs } = timedSetup([
        jsonResponse({}),
        jsonResponse({}),
        jsonResponse({}),
      ]);

      await client.getJson('/cards/named?exact=test');
      await client.getJson('/cards/random');
      await client.getJson('/cards/collection');

      expect(departs.map((d) => d.at)).toEqual([0, 600, 1_200]);
    });

    it('laisse les autres méthodes à 100 ms', async () => {
      const { client, departs } = timedSetup([
        jsonResponse({}),
        jsonResponse({}),
        jsonResponse({}),
      ]);

      await Promise.all([
        client.getJson('/sets'),
        client.getJson('/symbology'),
        client.getJson('/cards/search?q=set%3Atst'),
      ]);

      expect(departs).toEqual([
        { at: 0, path: '/sets' },
        { at: 100, path: '/symbology' },
        { at: 700, path: '/cards/search' },
      ]);
    });
  });

  describe('réponse 429 (trop de requêtes)', () => {
    it('rend l’erreur tout de suite, sans nouvel essai, avec le délai à attendre', async () => {
      const { client, departs, scheduler } = timedSetup([tooManyRequests('40'), jsonResponse({})]);

      const error = await captureError(client.getJson('/cards/search?q=x'));

      expect(error).toMatchObject({ kind: 'http', status: 429, retryAfterMs: 40_000 });
      // C'est à ce délai que les écrans reconnaissent qu'il faut patienter.
      expect(mustRetryLater(error)).toBe(true);
      expect(error.message).toBe(
        'Scryfall demande de ralentir (trop de requêtes) : aucun appel avant 40 secondes',
      );
      // Une seule requête, et aucune attente : la main est rendue aussitôt.
      expect(departs).toHaveLength(1);
      expect(scheduler.now()).toBe(0);
    });

    it('arrête les appels au moins 30 secondes, même si Retry-After demande moins', async () => {
      const { client } = timedSetup([tooManyRequests('24')]);

      const error = await captureError(client.getJson('/sets'));

      expect(error.retryAfterMs).toBe(PAUSE_AFTER_429_MS);
    });

    it('lit un Retry-After donné sous forme de date HTTP', async () => {
      const start = Date.parse('2026-12-22T15:20:42Z');
      const { client } = timedSetup([tooManyRequests('Tue, 22 Dec 2026 15:21:27 GMT')], start);

      const error = await captureError(client.getJson('/sets'));

      expect(error.retryAfterMs).toBe(45_000);
    });

    it('sans Retry-After lisible, arrête les appels 60 secondes', async () => {
      // « 40.5 », « +40 » et « -1 » seraient lus comme des années par `Date.parse`.
      const illisibles = [
        undefined,
        '',
        'bientôt',
        '40.5',
        '+40',
        '-1',
        '22 Dec 2026',
        '2040-05-01',
      ];
      for (const header of illisibles) {
        const { client } = timedSetup([tooManyRequests(header)]);

        const error = await captureError(client.getJson('/sets'));

        expect(error.retryAfterMs, String(header)).toBe(PAUSE_WITHOUT_RETRY_AFTER_MS);
      }
    });

    it('plafonne l’arrêt à 10 minutes, quel que soit le délai demandé', async () => {
      for (const header of ['86400', 'Fri, 01 May 2040 00:00:00 GMT']) {
        const { client } = timedSetup([tooManyRequests(header)]);

        const error = await captureError(client.getJson('/sets'));

        expect(error.retryAfterMs, header).toBe(MAX_PAUSE_MS);
        expect(error.message).toContain('aucun appel avant 600 secondes');
      }
    });

    it('pendant l’arrêt, refuse toute requête sans rien envoyer ni attendre', async () => {
      const { client, departs, scheduler } = timedSetup([tooManyRequests('40'), jsonResponse({})]);
      await captureError(client.getJson('/cards/search?q=x'));
      await scheduler.sleep(8_000);

      // Le joueur touche « Réessayer », ou un autre écran charge autre chose.
      const reessai = await captureError(client.getJson('/cards/search?q=x'));
      const extensions = await captureError(client.getJson('/sets'));

      expect(reessai).toMatchObject({ kind: 'paused', retryAfterMs: 32_000 });
      expect(reessai.message).toBe('Appels à Scryfall à l’arrêt : aucun appel avant 32 secondes');
      expect(extensions.kind).toBe('paused');
      expect(mustRetryLater(reessai)).toBe(true);
      expect(departs).toHaveLength(1);
      expect(scheduler.now()).toBe(8_000);
    });

    it('fait échouer aussitôt les requêtes qui attendaient déjà dans la file', async () => {
      const { client, departs, scheduler } = timedSetup([tooManyRequests('40'), jsonResponse({})]);

      const [cartes, extensions, symboles] = await Promise.all([
        captureError(client.getJson('/cards/search?q=x')),
        captureError(client.getJson('/sets')),
        captureError(client.getJson('/symbology')),
      ]);

      expect(cartes.status).toBe(429);
      expect(extensions.kind).toBe('paused');
      expect(symboles.kind).toBe('paused');
      expect(departs).toEqual([{ at: 0, path: '/cards/search' }]);
      expect(scheduler.now()).toBe(0);
    });

    it('après la fin de l’arrêt, les requêtes repartent', async () => {
      const { client, departs, scheduler } = timedSetup([
        tooManyRequests('40'),
        jsonResponse({ cartes: true }),
      ]);
      await captureError(client.getJson('/cards/search?q=x'));

      await scheduler.sleep(40_000);

      await expect(client.getJson('/cards/search?q=x')).resolves.toEqual({ cartes: true });
      expect(departs.map((d) => d.at)).toEqual([0, 40_000]);
    });

    it('garde la fin de l’arrêt : la page rechargée ou un autre onglet n’envoie rien non plus', async () => {
      let until: number | null = null;
      const pauseStore: PauseStore = {
        read: () => until,
        write(value) {
          until = value;
        },
      };
      const scheduler = virtualScheduler(1_000);
      const premier = vi.fn<typeof fetch>().mockResolvedValue(tooManyRequests('40'));
      await captureError(
        new ScryfallClient({ fetchFn: premier, scheduler, pauseStore }).getJson('/sets'),
      );
      expect(until).toBe(41_000);

      // Page rechargée 9 secondes plus tard : nouveau client, même mémoire.
      await scheduler.sleep(9_000);
      const second = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}));
      const error = await captureError(
        new ScryfallClient({ fetchFn: second, scheduler, pauseStore }).getJson('/sets'),
      );

      expect(error).toMatchObject({ kind: 'paused', retryAfterMs: 31_000 });
      expect(second).not.toHaveBeenCalled();
    });
  });

  describe('requête sans réponse (un navigateur cache ainsi un 429 sans en-têtes CORS)', () => {
    /** Client dont `fetch` échoue comme dans un navigateur, appareil connecté ou non. */
    function sansReponse(isOnline: boolean, ...suivantes: Response[]) {
      const scheduler = virtualScheduler();
      const fetchFn = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('Failed to fetch'));
      for (const response of suivantes) fetchFn.mockResolvedValueOnce(response);
      const client = new ScryfallClient({ fetchFn, scheduler, isOnline: () => isOnline });
      return { client, fetchFn, scheduler };
    }

    it('appareil connecté : même arrêt que pour un 429, 60 secondes', async () => {
      const { client, fetchFn, scheduler } = sansReponse(true, jsonResponse({}));

      const error = await captureError(client.getJson('/cards/search?q=x'));

      expect(error).toMatchObject({ kind: 'network', retryAfterMs: PAUSE_WITHOUT_RETRY_AFTER_MS });
      expect(error.message).toBe('Scryfall ne répond pas : aucun appel avant 60 secondes');
      expect(error.cause).toBeInstanceOf(TypeError);
      expect(mustRetryLater(error)).toBe(true);

      // « Réessayer » touché cinq fois de suite : plus aucune requête ne part.
      for (let i = 0; i < 5; i++) {
        await scheduler.sleep(1_000);
        expect((await captureError(client.getJson('/cards/search?q=x'))).kind).toBe('paused');
      }
      expect(fetchFn).toHaveBeenCalledOnce();
    });

    it('appareil connecté : dix chargements lancés ensemble n’envoient qu’une requête', async () => {
      const { client, fetchFn } = sansReponse(true);

      const errors = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          captureError(client.getJson(`/cards/search?q=set%3At${String(i)}`)),
        ),
      );

      expect(errors.map((e) => e.kind)).toEqual(['network', ...Array<string>(9).fill('paused')]);
      expect(errors.every((e) => mustRetryLater(e))).toBe(true);
      expect(fetchFn).toHaveBeenCalledOnce();
    });

    it('appareil connecté : les requêtes repartent après 60 secondes', async () => {
      const { client, fetchFn, scheduler } = sansReponse(true, jsonResponse({ ok: true }));
      await captureError(client.getJson('/sets'));

      await scheduler.sleep(PAUSE_WITHOUT_RETRY_AFTER_MS);

      await expect(client.getJson('/sets')).resolves.toEqual({ ok: true });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it('appareil hors ligne : simple erreur réseau, sans arrêt des appels', async () => {
      const { client, fetchFn } = sansReponse(false, jsonResponse({ ok: true }));

      const error = await captureError(client.getJson('/sets'));

      expect(error).toMatchObject({ kind: 'network', message: 'Scryfall est injoignable' });
      expect(error.retryAfterMs).toBeUndefined();
      expect(mustRetryLater(error)).toBe(false);
      // Le réseau revient : la requête suivante part sans attendre.
      await expect(client.getJson('/sets')).resolves.toEqual({ ok: true });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it('lit par défaut l’état de connexion du navigateur', async () => {
      const enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
      const client = new ScryfallClient({ fetchFn, scheduler: virtualScheduler() });

      expect((await captureError(client.getJson('/sets'))).retryAfterMs).toBeUndefined();

      enLigne.mockReturnValue(true);
      expect((await captureError(client.getJson('/sets'))).retryAfterMs).toBe(60_000);
    });
  });

  it('reprend le message de l’objet « error » de Scryfall', async () => {
    const corps = { object: 'error', status: 404, code: 'not_found', details: 'Introuvable' };
    const { client } = setup(jsonResponse(corps, 404));
    const error = await captureError(client.getJson('/sets/zzz'));
    expect(error).toMatchObject({ kind: 'http', status: 404, message: 'Introuvable' });
  });

  it('garde un message générique si le corps de l’erreur est illisible', async () => {
    const { client } = setup(new Response('<html>panne</html>', { status: 503 }));
    const error = await captureError(client.getJson('/sets'));
    expect(error).toMatchObject({ kind: 'http', status: 503, message: 'Erreur HTTP 503' });
  });

  it('signale une réponse qui n’est pas du JSON', async () => {
    const { client } = setup(new Response('pas du json', { status: 200 }));
    const error = await captureError(client.getJson('/sets'));
    expect(error.kind).toBe('invalid-response');
  });

  it('fait passer les requêtes par la file d’attente', async () => {
    const { client, scheduler } = setup(jsonResponse({}), jsonResponse({}), jsonResponse({}));
    await Promise.all([client.getJson('/a'), client.getJson('/b'), client.getJson('/c')]);
    expect(scheduler.sleeps).toEqual([100, 100]);
  });

  it('utilise le fetch global par défaut', async () => {
    const globalFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([1]));
    const client = new ScryfallClient({ queue: new RequestQueue(0) });
    await expect(client.getJson('/sets')).resolves.toEqual([1]);
    expect(globalFetch).toHaveBeenCalledOnce();
  });
});
