import { useState } from 'react';
import { useNavigate } from 'react-router';
import { sealedPath } from '../app/paths';
import { useServices } from '../app/services';
import { rememberOpening } from './sealed-session';

/*
 * Commencer un scellé simulé : 6 boosters ouverts par l'appli, rangés aussitôt dans un nouveau
 * lot simulé, puis l'écran d'ouverture. Sert à la tuile « Scellé simulé » de « Mes cartes » et
 * à « Nouvelle ouverture » dans le bilan d'un scellé.
 */

/** Les boosters sont sortis sans aucune carte : aucun lot vide n'est créé, et on le dit. */
export const EMPTY_BOOSTERS_MESSAGE =
  'Les boosters sont sortis vides : aucune carte de cette extension ne correspond à la composition de ses boosters. Aucun lot n’a été créé. Vérifie que ses cartes s’affichent dans la galerie, puis réessaie.';

/** Les cartes de l'extension n'ont pas pu être chargées : rien à ouvrir, aucun lot créé. */
export const SEALED_LOAD_ERROR =
  'Impossible d’ouvrir les boosters : les cartes de l’extension n’ont pas pu être chargées.';

export interface StartSealed {
  start: () => Promise<void>;
  busy: boolean;
  error: string | null;
}

export function useStartSealed(setCode: string): StartSealed {
  const { sealed, collectionStore } = useServices();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await sealed.start(setCode);
      if (result.kind === 'no-profile') {
        setError('La composition des boosters de cette extension n’est pas encore décrite.');
        return;
      }
      if (result.kind === 'empty') {
        setError(EMPTY_BOOSTERS_MESSAGE);
        return;
      }
      // Le lot est créé : « Mes cartes » le montre aussitôt, et l'écran d'ouverture reprend
      // les boosters déjà calculés.
      collectionStore.getState().track(result.pool);
      rememberOpening(result.poolId, result.opening);
      await navigate(sealedPath(setCode, result.poolId));
    } catch {
      setError(SEALED_LOAD_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return { start, busy, error };
}
