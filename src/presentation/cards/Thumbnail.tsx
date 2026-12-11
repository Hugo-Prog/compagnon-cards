import { frontImages, type Card } from '../../domain/cards/card';

/** Petite image de la carte (format `small`, sans retouche), ou son nom à défaut. */
export function Thumbnail({ card }: { card: Card }) {
  const images = frontImages(card);
  return images ? (
    <img className="thumb" src={images.small} alt="" width={49} height={68} loading="lazy" />
  ) : (
    <span className="thumb thumb--empty" aria-hidden="true" />
  );
}
