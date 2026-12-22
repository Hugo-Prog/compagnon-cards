import {
  RequestQueue,
  SCRYFALL_MIN_INTERVAL_MS,
  SCRYFALL_SEARCH_INTERVAL_MS,
} from './request-queue';
import { realScheduler, type Scheduler } from './scheduler';
import { scryfallErrorSchema } from './schemas';
import { ScryfallError } from './scryfall-error';

export const SCRYFALL_API_URL = 'https://api.scryfall.com';

/** En-tête Accept demandé par la documentation Scryfall. */
export const SCRYFALL_ACCEPT = 'application/json;q=0.9,*/*;q=0.8';

/**
 * Arrêt minimal de tous les appels à l'API après une réponse 429 (trop de requêtes) :
 * Scryfall limite alors l'accès pendant 30 secondes, et il « n'est pas acceptable d'ignorer »
 * un 429. Source : https://scryfall.com/docs/api/rate-limits (lue le 22 décembre 2026).
 */
export const PAUSE_AFTER_429_MS = 30_000;

/**
 * Arrêt quand l'en-tête `Retry-After` est absent ou illisible (un navigateur ne montre pas
 * toujours cet en-tête à la page) : 60 secondes, le délai que demande le message des
 * réponses 429 de Scryfall (« try again after 60 seconds », relevé le 22 décembre 2026).
 */
export const PAUSE_WITHOUT_RETRY_AFTER_MS = 60_000;

/**
 * Au-delà de ce délai, la requête n'attend pas pour réessayer : l'erreur est rendue tout de
 * suite. La file, elle, reste suspendue pendant tout le délai demandé.
 */
export const MAX_WAIT_AFTER_429_MS = 120_000;

/** Méthodes limitées à 2 requêtes par seconde ; les autres le sont à 10 par seconde. */
const SEARCH_PATHS = new Set([
  '/cards/search',
  '/cards/named',
  '/cards/random',
  '/cards/collection',
]);

/** Écart à respecter avant le départ d'une requête vers cette adresse. */
function intervalFor(url: string): number {
  return SEARCH_PATHS.has(new URL(url).pathname)
    ? SCRYFALL_SEARCH_INTERVAL_MS
    : SCRYFALL_MIN_INTERVAL_MS;
}

/**
 * Délai demandé par l'en-tête `Retry-After`, en millisecondes : un nombre de secondes ou
 * une date HTTP. Null si l'en-tête est absent ou illisible.
 */
function retryAfterMs(value: string | null, now: number): number | null {
  const text = value?.trim() ?? '';
  if (/^\d+$/.test(text)) return Number(text) * 1_000;
  const date = Date.parse(text);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

export interface ScryfallClientOptions {
  fetchFn?: typeof fetch;
  queue?: RequestQueue;
  scheduler?: Scheduler;
  baseUrl?: string;
  /**
   * User-Agent qui identifie l'appli. Envoyé seulement s'il est fourni : dans un
   * navigateur, c'est le navigateur qui envoie le sien et il refuse en général qu'on
   * le remplace (voir docs/versions/v0.1.0.md). Scryfall le demande ainsi : « keep the
   * browser's User-Agent intact » (https://scryfall.com/docs/api).
   */
  userAgent?: string;
}

/**
 * Client HTTP bas niveau de Scryfall. Toute requête passe par la file d'attente (une seule
 * à la fois, 2 par seconde au plus pour la recherche de cartes, 10 par seconde ailleurs),
 * avec les en-têtes requis, et n'est envoyée qu'à l'API Scryfall. Une réponse 429 suspend
 * toute la file.
 */
export class ScryfallClient {
  private readonly fetchFn: typeof fetch;
  private readonly queue: RequestQueue;
  private readonly scheduler: Scheduler;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  constructor(options: ScryfallClientOptions = {}) {
    // `fetch` est enveloppé pour ne pas perdre son contexte (« Illegal invocation »).
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    this.scheduler = options.scheduler ?? realScheduler;
    this.queue = options.queue ?? new RequestQueue(undefined, this.scheduler);
    this.baseUrl = options.baseUrl ?? SCRYFALL_API_URL;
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
      // Trop de requêtes : `send` a suspendu toute la file. Une seule nouvelle tentative,
      // qui attend la fin de la pause comme toutes les autres requêtes.
      if (this.pauseAfter429(response) > MAX_WAIT_AFTER_429_MS) {
        throw this.tooManyRequests(response);
      }
      response = await this.send(url);
      if (response.status === 429) {
        throw this.tooManyRequests(response);
      }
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
      let response: Response;
      try {
        response = await this.fetchFn(url, { headers: this.headers });
      } catch (cause) {
        throw new ScryfallError('network', 'Scryfall est injoignable', undefined, { cause });
      }
      if (response.status === 429) {
        // Dans la tâche elle-même : la file est suspendue avant qu'une autre requête parte.
        this.queue.pause(this.pauseAfter429(response));
      }
      return response;
    }, intervalFor(url));
  }

  /**
   * Durée de l'arrêt après une réponse 429 : au moins le délai de `Retry-After`, et au
   * moins 30 secondes ; 60 secondes si l'en-tête est absent ou illisible.
   */
  private pauseAfter429(response: Response): number {
    const asked = retryAfterMs(response.headers.get('Retry-After'), this.scheduler.now());
    return asked === null ? PAUSE_WITHOUT_RETRY_AFTER_MS : Math.max(PAUSE_AFTER_429_MS, asked);
  }

  private tooManyRequests(response: Response): ScryfallError {
    const seconds = Math.ceil(this.pauseAfter429(response) / 1_000);
    return new ScryfallError(
      'http',
      `Scryfall demande de ralentir (trop de requêtes) : aucun appel avant ${String(seconds)} secondes`,
      429,
    );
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
