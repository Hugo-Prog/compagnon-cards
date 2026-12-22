import { vi } from 'vitest';

/**
 * Avance l'horloge (`Date.now` seulement, les minuteries ne bougent pas) : après une suppression,
 * la poubelle ignore un second clic pendant une demi-seconde. Les appels se cumulent ; la
 * fonction rendue remet l'horloge du système.
 */
export function avancerHorloge(ms: number): () => void {
  const heure = Date.now() + ms;
  const espion = vi.spyOn(Date, 'now').mockReturnValue(heure);
  return () => {
    espion.mockRestore();
  };
}
