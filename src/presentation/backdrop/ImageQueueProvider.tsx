import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createImageQueue, type ImageQueue, type ImageQueueOptions } from './image-queue';

/*
 * La file d'attente des images d'une grille d'illustrations (voir image-queue.ts), partagée par
 * toutes ses tuiles et vidée quand la grille disparaît.
 */

const ImageQueueContext = createContext<ImageQueue | null>(null);

export function ImageQueueProvider({
  children,
  options,
}: {
  children: ReactNode;
  /** Réglages de la file (les tests réduisent les délais). */
  options?: ImageQueueOptions;
}) {
  const [queue] = useState(() => createImageQueue(options));
  // Au démontage, plus rien n'attend ni ne se charge (la file reste réutilisable : le mode
  // strict de React démonte puis remonte chaque composant une fois).
  useEffect(
    () => () => {
      queue.dispose();
    },
    [queue],
  );
  return <ImageQueueContext.Provider value={queue}>{children}</ImageQueueContext.Provider>;
}

/** La file de la grille qui contient la tuile. */
export function useImageQueue(): ImageQueue {
  const queue = useContext(ImageQueueContext);
  if (!queue) throw new Error('Une tuile d’illustration doit être dans un ImageQueueProvider.');
  return queue;
}
