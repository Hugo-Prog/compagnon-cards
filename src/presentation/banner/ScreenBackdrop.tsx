import type { CSSProperties } from 'react';
import type { SetStyle } from '../../domain/sets/set-style';
import type { ImageFrame } from './banner-prefs';
import { bannerVariables } from './set-look';

/**
 * Le style de l'image selon son cadrage. Remplissante : elle couvre le cadre, le point gardé au
 * centre. Entière : elle garde sa taille dans le cadre (jamais rognée), calée à gauche, au
 * centre ou à droite, et ses bords se fondent dans la couleur de l'extension (CSS).
 */
export function frameStyle(frame: ImageFrame): CSSProperties {
  const x = String(frame.x);
  const y = String(frame.y);
  const zoom = frame.zoom > 1 ? `scale(${String(frame.zoom)})` : '';
  if (frame.fit === 'remplir') {
    return {
      objectFit: 'cover',
      objectPosition: `${x}% ${y}%`,
      transform: zoom || undefined,
      transformOrigin: `${x}% ${y}%`,
    };
  }
  return {
    inset: 'auto',
    left: `${x}%`,
    top: `${y}%`,
    width: 'auto',
    height: 'auto',
    maxWidth: '100%',
    maxHeight: '100%',
    transform: [`translate(-${x}%, -${y}%)`, zoom].filter(Boolean).join(' '),
    transformOrigin: `${x}% ${y}%`,
  };
}

/**
 * « Mon image » sur tout l'écran de l'extension : derrière le bandeau et le contenu, sous un
 * dégradé transparent de la couleur de l'extension, plus sombre vers le bas pour que les cartes
 * restent lisibles. L'image est celle de la personne, gardée sur son appareil.
 */
export function ScreenBackdrop({
  image,
  frame,
  style,
  className = 'fond-ecran',
}: {
  image: string;
  frame: ImageFrame;
  style: SetStyle;
  /** « fond-ecran » sur l'écran ; une autre classe pour un aperçu dans un cadre. */
  className?: string;
}) {
  return (
    <div
      className={`${className} bandeau--${style.tone}`}
      style={bannerVariables(style)}
      aria-hidden="true"
    >
      <img
        className={`fond-ecran__image fond-ecran__image--${frame.fit}`}
        src={image}
        alt=""
        style={frameStyle(frame)}
      />
      <div className="fond-ecran__voile" />
    </div>
  );
}
