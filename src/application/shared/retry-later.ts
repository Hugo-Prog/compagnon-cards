/**
 * Vrai si la source distante a mis ses appels à l'arrêt : elle a répondu « trop de requêtes »
 * (HTTP 429), ou elle est restée sans réponse d'une façon qui peut en cacher un. Les
 * adaptateurs le signalent par une erreur dont le champ `status` vaut 429, ou dont le champ
 * `retryAfterMs` donne le délai à attendre. Réessayer tout de suite ne sert alors à rien :
 * il faut patienter.
 */
export function mustRetryLater(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    ('status' in error && error.status === 429) ||
    ('retryAfterMs' in error && typeof error.retryAfterMs === 'number')
  );
}
