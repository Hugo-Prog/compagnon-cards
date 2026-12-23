import { useEffect, useState, type KeyboardEvent } from 'react';

/*
 * Deux protections contre les appuis en trop pendant la révélation : la carte retournée arrive
 * là où l'on vient d'appuyer (sur la pile, puis sur la carte précédente), et elle accepterait
 * aussitôt l'appui suivant.
 */

/**
 * Un appui sur la carte ou sur la pile restante ne compte qu'après ce délai (ms) : le second
 * appui d'un double clic ou d'un double toucher retournerait sinon la carte suivante, et celle
 * qui vient d'arriver ne serait jamais vue. Le même délai que « Passer » après « Ouvrir ».
 */
export const TAP_DELAY_MS = 400;

/**
 * Vrai une fois le délai passé depuis l'arrivée de l'étape `step` (le rang de la carte). Chaque
 * nouvelle étape fait de nouveau attendre ; une étape qui ne change pas (`0`) ne fait attendre
 * qu'à l'arrivée de l'écran.
 */
export function useTapGuard(step: number): boolean {
  const [readyStep, setReadyStep] = useState<number | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setReadyStep(step);
    }, TAP_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [step]);
  return readyStep === step;
}

/**
 * Une touche maintenue ne retourne pas les cartes à la chaîne : la répétition automatique
 * d'Entrée ou d'Espace n'active pas le bouton (à brancher sur son `onKeyDown`).
 */
export function ignoreKeyRepeat(event: KeyboardEvent<HTMLElement>) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}
