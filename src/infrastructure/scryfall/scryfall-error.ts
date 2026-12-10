/**
 * Nature d'une erreur Scryfall :
 * - « network » : pas de réponse (hors ligne, DNS, CORS…) ;
 * - « http » : réponse avec un code d'erreur (404, 429, 500…) ;
 * - « invalid-response » : réponse illisible ou contraire au schéma attendu.
 */
export type ScryfallErrorKind = 'network' | 'http' | 'invalid-response';

export class ScryfallError extends Error {
  readonly kind: ScryfallErrorKind;
  /** Code HTTP, pour les erreurs de type « http ». */
  readonly status: number | undefined;

  constructor(kind: ScryfallErrorKind, message: string, status?: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ScryfallError';
    this.kind = kind;
    this.status = status;
  }
}
