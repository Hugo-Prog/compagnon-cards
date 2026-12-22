import { describe, expect, it, vi } from 'vitest';
import { isTooManyRequests } from '../../application/shared/too-many-requests';
import { jsonResponse } from '../../test/scryfall-fakes';
import { virtualScheduler } from '../../test/virtual-scheduler';
import { RequestQueue } from './request-queue';
import {
  MAX_WAIT_AFTER_429_MS,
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
    it('espace les recherches de cartes de 500 ms, pagination comprise', async () => {
      const { client, departs } = timedSetup([
        jsonResponse({}),
        jsonResponse({}),
        jsonResponse({}),
      ]);

      await client.getJson('/cards/search?q=set%3Atst');
      await client.getJson('https://api.scryfall.com/cards/search?q=set%3Atst&page=2');
      await client.getJson('/cards/search?q=set%3Atst+lang%3Afr');

      expect(departs.map((d) => d.at)).toEqual([0, 500, 1_000]);
    });

    it('applique aussi 500 ms à named, random et collection', async () => {
      const { client, departs } = timedSetup([
        jsonResponse({}),
        jsonResponse({}),
        jsonResponse({}),
      ]);

      await client.getJson('/cards/named?exact=test');
      await client.getJson('/cards/random');
      await client.getJson('/cards/collection');

      expect(departs.map((d) => d.at)).toEqual([0, 500, 1_000]);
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
        { at: 600, path: '/cards/search' },
      ]);
    });
  });

  describe('réponse 429 (trop de requêtes)', () => {
    it('attend au moins 30 secondes, puis retente une seule fois', async () => {
      const { client, departs } = timedSetup([
        tooManyRequests('24'),
        jsonResponse({ deuxieme: true }),
      ]);

      await expect(client.getJson('/cards/search?q=x')).resolves.toEqual({ deuxieme: true });

      expect(departs.map((d) => d.at)).toEqual([0, PAUSE_AFTER_429_MS]);
    });

    it('attend le délai de Retry-After quand il dépasse 30 secondes', async () => {
      const { client, departs } = timedSetup([tooManyRequests('40'), jsonResponse({})]);

      await client.getJson('/cards/search?q=x');

      expect(departs.map((d) => d.at)).toEqual([0, 40_000]);
    });

    it('lit un Retry-After donné sous forme de date', async () => {
      const start = Date.parse('2026-12-22T15:20:42Z');
      const { client, departs } = timedSetup(
        [tooManyRequests('Tue, 22 Dec 2026 15:21:27 GMT'), jsonResponse({})],
        start,
      );

      await client.getJson('/sets');

      expect(departs.map((d) => d.at)).toEqual([0, 45_000]);
    });

    it('sans Retry-After lisible, attend 60 secondes', async () => {
      for (const header of [undefined, 'bientôt']) {
        const { client, departs } = timedSetup([tooManyRequests(header), jsonResponse({})]);

        await client.getJson('/sets');

        expect(departs.map((d) => d.at)).toEqual([0, PAUSE_WITHOUT_RETRY_AFTER_MS]);
      }
    });

    it('suspend toute la file : les autres requêtes attendent aussi', async () => {
      const { client, departs } = timedSetup([
        tooManyRequests('24'),
        jsonResponse({ extensions: true }),
        jsonResponse({ cartes: true }),
      ]);

      const [cartes, extensions] = await Promise.all([
        client.getJson('/cards/search?q=x'),
        client.getJson('/sets'),
      ]);

      // La requête déjà en file passe la première, mais seulement après la pause.
      expect(departs).toEqual([
        { at: 0, path: '/cards/search' },
        { at: 30_000, path: '/sets' },
        { at: 30_500, path: '/cards/search' },
      ]);
      expect(cartes).toEqual({ cartes: true });
      expect(extensions).toEqual({ extensions: true });
    });

    it('abandonne après un second 429, avec une erreur claire', async () => {
      const { client, departs } = timedSetup([tooManyRequests('24'), tooManyRequests('40')]);

      const error = await captureError(client.getJson('/cards/search?q=x'));

      expect(error).toMatchObject({ kind: 'http', status: 429 });
      // C'est à ce statut que les écrans reconnaissent qu'il faut patienter.
      expect(isTooManyRequests(error)).toBe(true);
      expect(error.message).toBe(
        'Scryfall demande de ralentir (trop de requêtes) : aucun appel avant 40 secondes',
      );
      expect(departs).toHaveLength(2);
    });

    it('après l’abandon, la file reste suspendue pour l’appel suivant', async () => {
      const { client, departs } = timedSetup([
        tooManyRequests('24'),
        tooManyRequests('40'),
        jsonResponse({}),
      ]);
      await captureError(client.getJson('/cards/search?q=x'));

      // Le joueur touche « Réessayer » aussitôt : rien ne part avant la fin de la pause.
      await client.getJson('/cards/search?q=x');

      expect(departs.map((d) => d.at)).toEqual([0, 30_000, 70_000]);
    });

    it('au-delà de deux minutes demandées, rend l’erreur sans attendre et garde la file suspendue', async () => {
      const { client, departs, scheduler } = timedSetup([tooManyRequests('600'), jsonResponse({})]);

      const error = await captureError(client.getJson('/sets'));

      expect(error).toMatchObject({ kind: 'http', status: 429 });
      expect(error.message).toContain('aucun appel avant 600 secondes');
      expect(scheduler.now()).toBe(0);
      expect(MAX_WAIT_AFTER_429_MS).toBeLessThan(600_000);

      await client.getJson('/sets');
      expect(departs.map((d) => d.at)).toEqual([0, 600_000]);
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

  it('signale une erreur réseau', async () => {
    const { client } = setup(new TypeError('Failed to fetch'));
    const error = await captureError(client.getJson('/sets'));
    expect(error.kind).toBe('network');
    expect(error.cause).toBeInstanceOf(TypeError);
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
