import { useSyncExternalStore } from 'react';
import { useAppearance } from '../app/appearance';

/*
 * Ce que l'écran d'ouverture doit savoir de l'appareil : faut-il réduire les animations, et la
 * souris peut-elle survoler (ordinateur) ? Suivi en direct. Sans `matchMedia` (navigateur très
 * ancien, tests), aucune préférence du système : animations permises, pas de survol.
 */

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
/** Une souris ou un pavé tactile : le pointeur peut survoler le sachet. */
const FINE_HOVER = '(hover: hover) and (pointer: fine)';

/** Vrai si la requête média est vraie, suivi quand elle change. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => {
        list.removeEventListener('change', onChange);
      };
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
  );
}

/**
 * Vrai si les animations peuvent jouer : ni le réglage de l'appli (« Animations réduites ») ni
 * l'appareil (`prefers-reduced-motion`) ne demandent de les réduire. Sinon, tout devient de
 * simples fondus, sans inclinaison.
 */
export function useMotionAllowed(): boolean {
  const { motion } = useAppearance();
  const systemReduces = useMediaQuery(REDUCED_MOTION);
  return motion !== 'reduites' && !systemReduces;
}

/** Vrai sur un appareil dont le pointeur survole (souris) : le sachet suit alors la souris. */
export function useCanHover(): boolean {
  return useMediaQuery(FINE_HOVER);
}
