import { useState } from 'react';
import type { CardImages } from '../../domain/cards/card';
import { useCardZoom } from './card-zoom';
import { currentGalleryScreen, galleryImageCandidates, galleryImageSize } from './gallery-image';

/**
 * L'image d'une tuile, à la taille que demande le cran du zoom : la petite de Scryfall (146
 * pixels de large) aux crans serrés, la normale dès que les cartes grandissent, la grande aux
 * plus grands crans et sur les écrans denses, pour rester nette. L'image est affichée telle
 * quelle, sans retouche.
 *
 * Hors ligne, la taille demandée n'est pas toujours en cache : une extension gardée hors ligne
 * garde la petite et la normale, une galerie parcourue en grand n'a que la grande. À chaque
 * échec, la taille suivante prend sa place (grande ↔ normale, puis petite) ; les adresses déjà
 * échouées ne sont pas redemandées.
 *
 * La galerie et l'aperçu de « Cadrer mon image » passent tous deux par ici : l'aperçu montre la
 * même image que la galerie, repli compris.
 */
export function GalleryImage({
  images,
  alt,
  draggable,
}: {
  images: CardImages;
  /** Le nom de la carte dans la galerie ; vide dans l'aperçu, qui n'est qu'un décor. */
  alt: string;
  /** `false` dans l'aperçu : c'est « Mon image » qu'on y fait glisser, pas une carte. */
  draggable?: boolean;
}) {
  const zoom = useCardZoom();
  const candidates = galleryImageCandidates(images, galleryImageSize(zoom, currentGalleryScreen()));
  const [failed, setFailed] = useState<readonly string[]>([]);
  // Toutes ont échoué : la dernière reste (son texte de remplacement donne le nom de la carte).
  const src = candidates.find((url) => !failed.includes(url)) ?? candidates.at(-1);
  return (
    <img
      src={src}
      alt={alt}
      width={146}
      height={204}
      loading="lazy"
      draggable={draggable}
      onError={() => {
        if (src !== undefined && !failed.includes(src)) setFailed([...failed, src]);
      }}
    />
  );
}
