import type { SetStyle } from '../../domain/sets/set-style';
import type { ImageFrame } from './banner-prefs';
import { FramedImage } from './FramedImage';
import { bannerVariables } from './set-look';

/**
 * « Mon image » sur tout l'écran de l'extension : derrière le bandeau et le contenu, sous un
 * dégradé transparent de la couleur de l'extension, plus sombre vers le bas pour que les cartes
 * restent lisibles. L'image est celle de la personne, gardée sur son appareil.
 */
export function ScreenBackdrop({
  image,
  frame,
  style,
  ratio,
  className = 'fond-ecran',
}: {
  image: string;
  frame: ImageFrame;
  style: SetStyle;
  /** Largeur / hauteur de l'image, si on la connaît déjà. */
  ratio?: number | undefined;
  /** « fond-ecran » sur l'écran ; une autre classe pour un aperçu dans un cadre. */
  className?: string;
}) {
  return (
    <div
      className={`${className} bandeau--${style.tone}`}
      style={bannerVariables(style)}
      aria-hidden="true"
    >
      <FramedImage image={image} frame={frame} ratio={ratio} />
      <div className="fond-ecran__voile" />
    </div>
  );
}
