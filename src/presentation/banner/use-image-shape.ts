import { useState, type SyntheticEvent } from 'react';

/**
 * Le format réel d'une illustration, mesuré à son chargement. Les cartes sans bordure, les
 * sagas ou les pleines illustrations ont une illustration plus haute que large : rognée en
 * largeur, on n'en verrait qu'un morceau. Plus haute (ou presque carrée), elle se montre alors
 * entière, calée à droite, et le reste du bandeau prend la couleur de l'extension.
 */

/** En dessous de ce rapport largeur / hauteur, l'illustration se montre entière. */
export const WHOLE_BELOW_RATIO = 1.15;

export function isTallImage(width: number, height: number): boolean {
  return width > 0 && height > 0 && width / height < WHOLE_BELOW_RATIO;
}

/** Vrai si l'image affichée est haute ; `onLoad` à poser sur l'image. */
export function useImageShape(src: string | undefined): {
  tall: boolean;
  onLoad: (event: SyntheticEvent<HTMLImageElement>) => void;
} {
  const [measured, setMeasured] = useState<{ src: string; tall: boolean } | null>(null);
  return {
    tall: measured !== null && measured.src === src && measured.tall,
    onLoad: (event) => {
      const img = event.currentTarget;
      setMeasured({ src: src ?? '', tall: isTallImage(img.naturalWidth, img.naturalHeight) });
    },
  };
}
