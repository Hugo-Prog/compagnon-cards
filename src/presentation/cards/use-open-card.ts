import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** Paramètre de l'adresse qui garde la carte ouverte dans la fiche (`?carte=<identifiant>`). */
export const OPEN_CARD_PARAM = 'carte';

/**
 * Carte ouverte dans la fiche d'un écran (deck, lot, collection), gardée dans l'adresse :
 * après un passage par la fiche complète, « retour » rouvre la fiche sur la même carte.
 * Ouvrir, changer de carte ou fermer remplace l'entrée de l'historique au lieu d'en ajouter
 * une, pour que « retour » quitte l'écran et ne repasse pas par chaque carte vue.
 */
export function useOpenCard(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const openId = params.get(OPEN_CARD_PARAM);
  const setOpenId = useCallback(
    (id: string | null) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (id === null) next.delete(OPEN_CARD_PARAM);
          else next.set(OPEN_CARD_PARAM, id);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [openId, setOpenId];
}
