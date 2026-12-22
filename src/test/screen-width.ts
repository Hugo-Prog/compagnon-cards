import { vi } from 'vitest';

/**
 * Largeur d'écran simulée. jsdom fait 1024 px de large et répond à `matchMedia` : c'est déjà un
 * « grand écran ». `large: false` donne un téléphone (aucune requête `min-width` ne répond).
 *
 * `tourner` change la largeur en cours de route, comme une fenêtre redimensionnée, et prévient
 * ceux qui écoutent. À défaire avec `vi.unstubAllGlobals()`.
 */
export function simulerEcran(large: boolean) {
  const etat = { large };
  const ecoutes = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return etat.large && query.includes('min-width');
    },
    addEventListener: (_: string, ecoute: () => void) => ecoutes.add(ecoute),
    removeEventListener: (_: string, ecoute: () => void) => ecoutes.delete(ecoute),
  }));
  return {
    tourner(versLarge: boolean) {
      etat.large = versLarge;
      for (const ecoute of ecoutes) ecoute();
    },
    ecoutes,
  };
}
