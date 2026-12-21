import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** Paramètre de l'adresse qui garde la vue à plat d'un écran (`?vue=toutes`, `?vue=tous`). */
export const VIEW_PARAM = 'vue';

/**
 * La vue d'un écran qui range par extension (Mes cartes, Decks) : « Par extension », ou tout à
 * plat (« Toutes mes cartes », « Tous mes decks »). Le choix est gardé dans l'adresse sous la
 * valeur `flatValue` : recharger la page, ou revenir d'un autre écran, retrouve la même vue.
 * Changer de vue remplace l'entrée de l'historique : « retour » quitte l'écran.
 */
export function useFlatView(flatValue: string): [boolean, (flat: boolean) => void] {
  const [params, setParams] = useSearchParams();
  const flat = params.get(VIEW_PARAM) === flatValue;
  const setFlat = useCallback(
    (next: boolean) => {
      setParams(
        (previous) => {
          const updated = new URLSearchParams(previous);
          if (next) updated.set(VIEW_PARAM, flatValue);
          else updated.delete(VIEW_PARAM);
          return updated;
        },
        { replace: true },
      );
    },
    [setParams, flatValue],
  );
  return [flat, setFlat];
}
