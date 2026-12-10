import { RequestQueue } from './request-queue';
import { realScheduler, type Scheduler } from './scheduler';
import { scryfallErrorSchema } from './schemas';
import { ScryfallError } from './scryfall-error';

export const SCRYFALL_API_URL = 'https://api.scryfall.com';

/** En-tête Accept demandé par la documentation Scryfall. */
export const SCRYFALL_ACCEPT = 'application/json;q=0.9,*/*;q=0.8';

/** Pause avant la nouvelle tentative qui suit une réponse 429 (trop de requêtes). */
export const RETRY_AFTER_429_MS = 1_000;

export interface ScryfallClientOptions {
  fetchFn?: typeof fetch;
  queue?: RequestQueue;
  scheduler?: Scheduler;
  baseUrl?: string;
  /**
   * User-Agent qui identifie l'appli. Envoyé seulement s'il est fourni : dans un
   * navigateur, c'est le navigateur qui envoie le sien et il refuse en général qu'on
   * le remplace (voir docs/versions/v0.1.0.md).
   */
  userAgent?: string;
  retryDelayMs?: number;
}

/**
 * Client HTTP bas niveau de Scryfall. Toute requête passe par la file d'attente,
 * avec les en-têtes requis, et n'est envoyée qu'à l'API Scryfall.
 */
export class ScryfallClient {
  private readonly fetchFn: typeof fetch;
  private readonly queue: RequestQueue;
  private readonly scheduler: Scheduler;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly retryDelayMs: number;

  constructor(options: ScryfallClientOptions = {}) {
    // `fetch` est enveloppé pour ne pas perdre son contexte (« Illegal invocation »).
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    this.scheduler = options.scheduler ?? realScheduler;
    this.queue = options.queue ?? new RequestQueue(undefined, this.scheduler);
    this.baseUrl = options.baseUrl ?? SCRYFALL_API_URL;
    this.retryDelayMs = options.retryDelayMs ?? RETRY_AFTER_429_MS;
    this.headers = { Accept: SCRYFALL_ACCEPT };
    if (options.userAgent !== undefined) {
      this.headers['User-Agent'] = options.userAgent;
    }
  }

  /**
   * Lit une ressource JSON. Accepte un chemin (« /sets ») ou une adresse complète
   * de l'API (comme `next_page`). Le contenu n'est pas encore validé : c'est le rôle
   * des schémas zod de l'appelant.
   */
  async getJson(pathOrUrl: string): Promise<unknown> {
    const url = this.resolve(pathOrUrl);
    let response = await this.send(url);
    if (response.status === 429) {
      // Trop de requêtes : on patiente, puis une seule nouvelle tentative.
      await this.scheduler.sleep(this.retryDelayMs);
      response = await this.send(url);
    }
    if (!response.ok) {
      throw await this.httpError(response);
    }
    try {
      return (await response.json()) as unknown;
    } catch (cause) {
      throw new ScryfallError('invalid-response', 'Réponse Scryfall illisible', undefined, {
        cause,
      });
    }
  }

  private resolve(pathOrUrl: string): string {
    const url = new URL(pathOrUrl, this.baseUrl);
    if (url.origin !== new URL(this.baseUrl).origin) {
      throw new ScryfallError('invalid-response', `Adresse hors de l'API Scryfall : ${url.href}`);
    }
    return url.href;
  }

  private send(url: string): Promise<Response> {
    return this.queue.enqueue(async () => {
      try {
        return await this.fetchFn(url, { headers: this.headers });
      } catch (cause) {
        throw new ScryfallError('network', 'Scryfall est injoignable', undefined, { cause });
      }
    });
  }

  private async httpError(response: Response): Promise<ScryfallError> {
    let details = `Erreur HTTP ${response.status}`;
    try {
      const parsed = scryfallErrorSchema.safeParse(await response.json());
      if (parsed.success) {
        details = parsed.data.details;
      }
    } catch {
      // Corps absent ou illisible : on garde le message générique.
    }
    return new ScryfallError('http', details, response.status);
  }
}
