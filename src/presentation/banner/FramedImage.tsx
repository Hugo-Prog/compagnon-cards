import { useEffect, useRef, useState } from 'react';
import type { ImageFrame } from './banner-prefs';
import { frameVariables, ratioOf, type Size } from './image-framing';

/**
 * Les dimensions réelles d'une image, mesurées à son chargement (`onLoad`, à poser sur une
 * balise qui la montre). Elles valent pour l'adresse mesurée seulement : une autre image repart
 * de rien.
 */
export function useImageSize(src: string | undefined): {
  size: Size | undefined;
  onLoad: (img: HTMLImageElement) => void;
} {
  const [measured, setMeasured] = useState<{ src: string; size: Size } | null>(null);
  return {
    size: measured !== null && measured.src === src ? measured.size : undefined,
    onLoad: (img) => {
      const size = { width: img.naturalWidth, height: img.naturalHeight };
      if (src !== undefined && ratioOf(size) !== undefined) setMeasured({ src, size });
    },
  };
}

/**
 * « Mon image », cadrée dans sa zone (le bandeau ou tout l'écran, un bloc qui porte
 * `container-type: size`) : entière ou remplissant la zone, calée, agrandie, ses bords rognés
 * ou non. C'est l'image de la personne, gardée sur son appareil, jamais une illustration de
 * carte. Sa place se calcule à partir de ses proportions : tant qu'elles ne sont pas connues
 * (l'image se charge), elle reste cachée.
 */
export function FramedImage({
  image,
  frame,
  ratio,
}: {
  image: string;
  frame: ImageFrame;
  /** Largeur / hauteur de l'image, si on la connaît déjà ; sinon elle est mesurée ici. */
  ratio?: number | undefined;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const { size, onLoad } = useImageSize(image);
  // Une image déjà chargée (en cache) n'envoie pas toujours « load » : on la mesure à la pose.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) onLoad(img);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à la pose de chaque image seulement
  }, [image]);
  const known = ratio ?? ratioOf(size);
  const classes = ['image-cadree', `image-cadree--${frame.fit}`];
  if (frame.trim) classes.push('image-cadree--rognee');
  if (known === undefined) classes.push('image-cadree--attente');
  return (
    <img
      ref={ref}
      className={classes.join(' ')}
      src={image}
      alt=""
      draggable={false}
      style={known === undefined ? undefined : frameVariables(frame, known)}
      onLoad={(e) => {
        onLoad(e.currentTarget);
      }}
    />
  );
}

/** « Mon image » dans la seule zone du bandeau : sous le voile du bandeau, derrière son titre. */
export function BannerImage(props: {
  image: string;
  frame: ImageFrame;
  ratio?: number | undefined;
}) {
  return (
    <div className="bandeau__cadre" aria-hidden="true">
      <FramedImage {...props} />
    </div>
  );
}
