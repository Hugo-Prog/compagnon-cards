import {
  MAX_PAUSE_MS,
  QueuePausedError,
  RequestQueue,
  SCRYFALL_MIN_INTERVAL_MS,
  SCRYFALL_SEARCH_INTERVAL_MS,
  type PauseStore,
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
 * Arrêt quand le délai demandé n'est pas connu : 60 secondes, le délai que demande le message
 * des réponses 429 de Scryfall (« try again after 60 seconds », relevé le 22 décembre 2026).
 * C'est le cas d'un 429 sans en-tête `Retry-After` lisible, et surtout d'une requête restée
 * sans réponse alors que l'appareil est connecté : les réponses 429 relevées le 22 décembre
 * 2026 n'ont pas d'en-têtes CORS, et le navigateur les présente donc à la page comme une
 * panne de réseau, sans code ni en-tête.
 */
export const PAUSE_WITHOUT_RETRY_AFTER_MS = 60_000;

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

/** Date HTTP (RFC 9110), la seule forme de date admise : « Tue, 22 Dec 2026 15:21:27 GMT ». */
const HTTP_DATE = /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/;

/**
 * Délai demandé par l'en-tête `Retry-After`, en millisecondes : un nombre entier de secondes
 * ou une date HTTP, rien d'autre (`Date.parse` seul lirait « 40.5 » comme une année).
 * Null si l'en-tête est absent ou illisible.
 */
function retryAfterMs(value: string | null, now: number): number | null {
  const text = value?.trim() ?? '';
  if (/^\d+$/.test(text)) return Number(text) * 1_000;
  const date = HTTP_DATE.test(text) ? Date.parse(text) : Number.NaN;
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

/** Vrai si l'appareil se dit connecté (toujours vrai hors d'un navigateur). */
function deviceIsOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine;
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
  /** Dit si l'appareil est connecté ; par défaut, `navigator.onLine`. */
  isOnline?: () => boolean;
  /**
   * Où garder la fin de l'arrêt qui suit un 429, pour qu'il survive au rechargement de la
   * page et vaille pour tous les onglets. Sans effet si `queue` est fournie.
   */
  pauseStore?: PauseStore;
}

/**
 * Client HTTP bas niveau de Scryfall. Toute requête passe par la file d'attente (une seule
 * à la fois, 2 par seconde au plus pour la recherche de cartes, 10 par seconde ailleurs),
 * avec les en-têtes requis, et n'est envoyée qu'à l'API Scryfall.
 *
 * Une réponse 429 met tous les appels à l'arrêt : aucune requête ne part avant la fin du
 * délai demandé, pas même un nouvel essai, et toute demande est refusée aussitôt par une
 * erreur qui porte le temps restant (`retryAfterMs`). Il en va de même quand une requête
 * reste sans réponse alors que l'appareil est connecté : c'est sous cette forme qu'un
 * navigateur présente un 429 de Scryfall.
 */
export class ScryfallClient {
  private readonly fetchFn: typeof fetch;
  private readonly queue: RequestQueue;
  private readonly scheduler: Scheduler;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly isOnline: () => boolean;

  constructor(options: ScryfallClientOptions = {}) {
    // `fetch` est enveloppé pour ne pas perdre son contexte (« Illegal invocation »).
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    this.scheduler = options.scheduler ?? realScheduler;
    this.queue = options.queue ?? new RequestQueue(undefined, this.scheduler, options.pauseStore);
    this.baseUrl = options.baseUrl ?? SCRYFALL_API_URL;
    this.headers = { Accept: SCRYFALL_ACCEPT };
    if (options.userAgent !== undefined) {
      this.headers['User-Agent'] = options.userAgent;
    }
    this.isOnline = options.isOnline ?? deviceIsOnline;
  }

  /**
   * Lit une ressource JSON. Accepte un chemin (« /sets ») ou une adresse complète
   * de l'API (comme `next_page`). Le contenu n'est pas encore validé : c'est le rôle
   * des schémas zod de l'appelant.
   */
  async getJson(pathOrUrl: string): Promise<unknown> {
    const url = this.resolve(pathOrUrl);
    const response = await this.send(url);
    if (response.status === 429) {
      // Trop de requêtes : `send` a mis tous les appels à l'arrêt. Aucun nouvel essai ici.
      throw this.stopped('http', 'Scryfall demande de ralentir (trop de requêtes)', 429);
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

  private async send(url: string): Promise<Response> {
    try {
      return await this.queue.enqueue(async () => {
        let response: Response;
        try {
          response = await this.fetchFn(url, { headers: this.headers });
        } catch (cause) {
          if (!this.isOnline()) {
            throw new ScryfallError('network', 'Scryfall est injoignable', undefined, { cause });
          }
          // Connecté, mais sans réponse lisible : peut-être un 429, que le navigateur cache
          // à la page faute d'en-têtes CORS. Dans le doute, même arrêt que pour un 429.
          this.queue.pause(PAUSE_WITHOUT_RETRY_AFTER_MS);
          throw this.stopped('network', 'Scryfall ne répond pas', undefined, cause);
        }
        if (response.status === 429) {
          // Dans la tâche elle-même : la file est suspendue avant qu'une autre requête parte.
          this.queue.pause(this.pauseAfter429(response));
        }
        return response;
      }, intervalFor(url));
    } catch (error) {
      if (error instanceof QueuePausedError) {
        // Appels à l'arrêt : la requête n'est pas partie.
        throw this.stopped('paused', 'Appels à Scryfall à l’arrêt', undefined, error);
      }
      throw error;
    }
  }

  /**
   * Durée de l'arrêt après une réponse 429 : au moins le délai de `Retry-After`, et au
   * moins 30 secondes ; 60 secondes si l'en-tête est absent ou illisible ; 10 minutes au plus.
   */
  private pauseAfter429(response: Response): number {
    const asked = retryAfterMs(response.headers.get('Retry-After'), this.scheduler.now());
    return asked === null
      ? PAUSE_WITHOUT_RETRY_AFTER_MS
      : Math.min(MAX_PAUSE_MS, Math.max(PAUSE_AFTER_429_MS, asked));
  }

  /** Erreur qui dit que les appels sont à l'arrêt, avec le temps qui reste. */
  private stopped(
    kind: 'http' | 'network' | 'paused',
    reason: string,
    status?: number,
    cause?: unknown,
  ): ScryfallError {
    const retryAfterMs = this.queue.pauseRemainingMs();
    const seconds = Math.ceil(retryAfterMs / 1_000);
    return new ScryfallError(
      kind,
      `${reason} : aucun appel avant ${String(seconds)} secondes`,
      status,
      {
        retryAfterMs,
        ...(cause === undefined ? {} : { cause }),
      },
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
