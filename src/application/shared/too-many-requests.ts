/**
 * Vrai si l'erreur vient d'une réponse « trop de requêtes » (HTTP 429) de la source distante.
 * Les adaptateurs la signalent par une erreur dont le champ `status` vaut 429. Il faut alors
 * patienter avant de réessayer : la connexion du joueur n'y est pour rien.
 */
export function isTooManyRequests(error: unknown): boolean {
  return error instanceof Error && 'status' in error && error.status === 429;
}
