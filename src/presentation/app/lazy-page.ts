import type { ComponentType } from 'react';

/** Marque posée avant de recharger la page, pour ne le faire qu'une fois de suite. */
const RELOAD_FLAG = 'compagnon-cards:rechargement-ecran';

/**
 * Charge le code d'un écran seulement quand on l'ouvre (`import()` dynamique), pour la propriété
 * `lazy` d'une route.
 *
 * Après une mise en ligne, une page restée ouverte peut demander un morceau de code qui
 * n'existe plus. On recharge alors l'appli une fois, pour prendre la nouvelle version ; si le
 * chargement échoue encore, l'erreur remonte à l'écran d'erreur des routes.
 */
export function lazyPage(
  load: () => Promise<ComponentType>,
  reload: () => void = () => {
    window.location.reload();
  },
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = safeSession(),
): () => Promise<{ Component: ComponentType }> {
  return async () => {
    try {
      const Component = await load();
      storage?.removeItem(RELOAD_FLAG);
      return { Component };
    } catch (error) {
      if (storage?.getItem(RELOAD_FLAG) === null) {
        storage.setItem(RELOAD_FLAG, '1');
        reload();
        // La page se recharge : rien d'autre à afficher d'ici là.
        return new Promise<never>(() => undefined);
      }
      throw error;
    }
  };
}

/** Stockage de session, s'il est permis (navigation privée stricte : non). */
function safeSession(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
