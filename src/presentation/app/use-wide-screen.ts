import { useSyncExternalStore } from 'react';

/** Le point de rupture « grand écran » de l'appli : celui de styles.css. */
export const WIDE_SCREEN = '(min-width: 64rem)';

/** Au-delà d'un téléphone : une tablette, une fenêtre d'ordinateur étroite (styles.css). */
export const MEDIUM_SCREEN = '(min-width: 48rem)';

/**
 * Vrai quand l'écran répond à la requête, suivi en direct quand la fenêtre change de taille.
 * Sans `matchMedia` (navigateur très ancien, tests), c'est non : la disposition téléphone.
 */
export function useMediaQuery(media: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const query = window.matchMedia(media);
      query.addEventListener('change', onChange);
      return () => {
        query.removeEventListener('change', onChange);
      };
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(media).matches,
  );
}

/** Vrai sur grand écran (ordinateur). */
export function useWideScreen(): boolean {
  return useMediaQuery(WIDE_SCREEN);
}
