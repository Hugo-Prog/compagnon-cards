import { useEffect, useState } from 'react';
import { RETRY_DELAYS_MS } from '../backdrop/IllustrationTile';

/**
 * - « loading » : l'image est demandée ;
 * - « waiting » : elle a échoué, un nouvel essai suit dans quelques secondes ;
 * - « loaded » : elle est là ;
 * - « failed » : elle a échoué à chaque essai, ou l'appareil est hors ligne.
 */
export type LoadPhase = 'loading' | 'waiting' | 'loaded' | 'failed';

interface LoadState {
  image: string | undefined;
  phase: LoadPhase;
  /** Combien d'essais ont échoué. */
  tries: number;
  /** L'appareil était-il connecté au dernier échec ? */
  online: boolean;
}

/**
 * Où en est une image d'un bloc. Une image qui échoue alors que l'appareil est connecté est
 * redemandée après 2 s, puis 5 s, comme les illustrations des autres écrans ; hors ligne, elle
 * l'est quand le réseau revient. Une autre adresse repart de zéro.
 *
 * `attempt` numérote les essais : posé en `key` sur l'image, il en fait une nouvelle requête.
 */
export function useImageLoad(image: string | undefined, online: boolean) {
  const fresh: LoadState = { image, phase: 'loading', tries: 0, online };
  const [kept, setKept] = useState<LoadState>(fresh);
  const backOnline = kept.phase === 'failed' && !kept.online && online;
  const state = kept.image === image && !backOnline ? kept : fresh;
  const { phase, tries } = state;

  useEffect(() => {
    if (phase !== 'waiting') return;
    const timer = setTimeout(
      () => {
        setKept((s) => (s.phase === 'waiting' ? { ...s, phase: 'loading' } : s));
      },
      RETRY_DELAYS_MS[tries - 1],
    );
    return () => {
      clearTimeout(timer);
    };
  }, [phase, tries, image]);

  return {
    phase,
    attempt: tries,
    onLoaded: () => {
      setKept({ ...state, phase: 'loaded' });
    },
    onFailed: () => {
      // Une image montrée deux fois (le symbole) échoue deux fois : un seul essai est compté.
      if (phase !== 'loading') return;
      const again = online && tries < RETRY_DELAYS_MS.length;
      setKept({ image, phase: again ? 'waiting' : 'failed', tries: tries + 1, online });
    },
  };
}
