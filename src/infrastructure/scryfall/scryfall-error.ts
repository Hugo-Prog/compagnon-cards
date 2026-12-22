/**
 * Nature d'une erreur Scryfall :
 * - « network » : pas de réponse (hors ligne, DNS, CORS…) ;
 * - « http » : réponse avec un code d'erreur (404, 429, 500…) ;
 * - « invalid-response » : réponse illisible ou contraire au schéma attendu ;
 * - « paused » : requête non envoyée, parce que les appels à l'API sont à l'arrêt.
 */
export type ScryfallErrorKind = 'network' | 'http' | 'invalid-response' | 'paused';

export interface ScryfallErrorOptions extends ErrorOptions {
  /** Délai pendant lequel plus aucune requête ne partira, en millisecondes. */
  retryAfterMs?: number;
}

export class ScryfallError extends Error {
  readonly kind: ScryfallErrorKind;
  /** Code HTTP, pour les erreurs de type « http ». */
  readonly status: number | undefined;
  /**
   * Délai avant lequel il est inutile de réessayer, en millisecondes : les appels à l'API
   * sont à l'arrêt (réponse 429, ou absence de réponse qui peut en cacher une).
   */
  readonly retryAfterMs: number | undefined;

  constructor(
    kind: ScryfallErrorKind,
    message: string,
    status?: number,
    options?: ScryfallErrorOptions,
  ) {
    super(message, options);
    this.name = 'ScryfallError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = options?.retryAfterMs;
  }
}
