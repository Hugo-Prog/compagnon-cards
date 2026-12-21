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
      // Le lot est créé : « Mes cartes » le montre aussitôt, et l'écran d'ouverture reprend
      // les boosters déjà calculés.
      collectionStore.getState().track(result.pool);
      rememberOpening(result.poolId, result.opening);
      await navigate(sealedPath(setCode, result.poolId));
    } catch {
      setError(
        'Impossible d’ouvrir les boosters : les cartes de l’extension n’ont pas pu être chargées.',
      );
    } finally {
      setBusy(false);
    }
  };

  return { start, busy, error };
}
