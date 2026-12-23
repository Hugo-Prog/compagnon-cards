import { useEffect } from 'react';
import type { CardImages } from '../../../domain/cards/card';
import { largeSources } from './CardFace';

/*
 * L'image d'une carte demandée d'avance : la carte se retourne toute seule en arrivant, son
 * image doit donc déjà être là (ou en route). Le navigateur la garde, et la carte révélée en
 * grand la retrouve : mêmes adresses, même choix entre le format `normal` et le format `large`.
 */

/**
 * Demande au navigateur l'image d'une carte qui va être révélée en grand (`undefined` : aucune
 * carte à préparer). L'image seule est demandée : rien n'est affiché.
 */
export function usePreloadedImage(image: CardImages | undefined): void {
  useEffect(() => {
    if (image === undefined || typeof Image === 'undefined') return;
    const preload = new Image();
    const sources = largeSources(image);
    if (sources) {
      preload.sizes = sources.sizes;
      preload.srcset = sources.srcSet;
    }
    preload.src = image.normal;
  }, [image]);
}
