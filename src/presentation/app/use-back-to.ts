import { useLocation } from 'react-router';

/**
 * D'où vient-on ? Un lien peut dire à l'écran qu'il ouvre où revenir (`state`) : ainsi « ← Mes
 * cartes » ramène à toute la collection quand on en vient, et à l'onglet de l'extension sinon.
 */
export interface BackTo {
  /** Adresse de l'écran d'où l'on vient. */
  depuis: string;
  /** Son nom, pour le lien de retour (« Mes cartes », « Pack Avant-première »). */
  retour: string;
}

/** L'état à passer à un lien pour que l'écran ouvert sache où revenir. */
export const backState = (depuis: string, retour: string): { state: BackTo } => ({
  state: { depuis, retour },
});

/** Le retour : celui que le lien a donné, sinon celui par défaut. */
export function useBackTo(fallback: BackTo): BackTo {
  const state: unknown = useLocation().state;
  if (typeof state !== 'object' || state === null) return fallback;
  const { depuis, retour } = state as Partial<Record<keyof BackTo, unknown>>;
  return typeof depuis === 'string' && depuis.startsWith('/') && typeof retour === 'string'
    ? { depuis, retour }
    : fallback;
}
