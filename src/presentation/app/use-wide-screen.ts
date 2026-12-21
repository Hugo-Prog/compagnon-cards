import { useSyncExternalStore } from 'react';

/** Le point de rupture « grand écran » de l'appli : celui de styles.css. */
export const WIDE_SCREEN = '(min-width: 64rem)';

/**
 * Vrai sur grand écran (ordinateur), suivi en direct quand la fenêtre change de taille.
 * Sans `matchMedia` (navigateur très ancien, tests), on retombe sur la disposition téléphone.
 */
export function useWideScreen(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const query = window.matchMedia(WIDE_SCREEN);
      query.addEventListener('change', onChange);
      return () => {
        query.removeEventListener('change', onChange);
      };
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(WIDE_SCREEN).matches,
  );
}
