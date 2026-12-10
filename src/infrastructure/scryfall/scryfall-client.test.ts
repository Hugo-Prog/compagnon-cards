import { describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '../../test/scryfall-fakes';
import { virtualScheduler } from '../../test/virtual-scheduler';
import { RequestQueue } from './request-queue';
import { SCRYFALL_ACCEPT, ScryfallClient } from './scryfall-client';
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

  it('après un 429, patiente puis retente une seule fois', async () => {
    const { client, fetchFn, scheduler } = setup(
      jsonResponse({}, 429),
      jsonResponse({ deuxieme: true }),
    );

    await expect(client.getJson('/sets')).resolves.toEqual({ deuxieme: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(scheduler.sleeps).toContain(1_000);
  });

  it('abandonne après un second 429', async () => {
    const { client, fetchFn } = setup(jsonResponse({}, 429), jsonResponse({}, 429));
    const error = await captureError(client.getJson('/sets'));
    expect(error).toMatchObject({ kind: 'http', status: 429 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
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
