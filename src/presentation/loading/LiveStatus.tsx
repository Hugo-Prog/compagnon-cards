import { useElapsed } from './use-loading-display';

/** Le temps laissé à la zone d'annonce, vide, avant de recevoir son premier texte. */
export const ANNOUNCE_DELAY_MS = 100;

/**
 * Une annonce pour les lecteurs d'écran, invisible à l'écran. La zone est posée vide, puis
 * remplie un instant après : une zone d'annonce créée avec son texte déjà dedans n'est pas
 * toujours lue (un lecteur d'écran n'annonce à coup sûr que ce qui change dans une zone qu'il
 * connaît déjà).
 */
export function LiveStatus({ text }: { text: string }) {
  const ready = useElapsed(true, ANNOUNCE_DELAY_MS);
  return (
    <p role="status" className="visually-hidden">
      {ready ? text : ''}
    </p>
  );
}
