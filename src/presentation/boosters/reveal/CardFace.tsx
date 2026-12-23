import { useState } from 'react';
import type { CardImages } from '../../../domain/cards/card';
import { cardSides, revealName, type RevealCard } from './reveal-card';

/*
 * La face visible d'une carte révélée : son image entière, telle quelle, sans filtre ni effet.
 * Une carte recto verso montre la face demandée. Sans image (données absentes, image qui ne se
 * charge pas), un cadre de l'appli avec le nom de la carte.
 */

/**
 * La largeur de la carte révélée en grand, pour que le navigateur choisisse son image : à peu
 * près la moitié de la hauteur de l'écran sur un écran large, presque toute la largeur sinon.
 */
const LARGE_SIZES = '(min-aspect-ratio: 5/4) 52vh, 87vw';

/**
 * Les images proposées au navigateur pour une carte montrée en grand : le format `normal`
 * (488 × 680) et, s'il est connu, le format `large` (672 × 936), plus net sur un grand écran ou
 * un téléphone à haute densité. Les deux sont l'image entière de la carte.
 */
export function largeSources(image: CardImages): { srcSet: string; sizes: string } | undefined {
  if (image.large === undefined) return undefined;
  return { srcSet: `${image.normal} 488w, ${image.large} 672w`, sizes: LARGE_SIZES };
}

export function CardFace({
  item,
  side = 0,
  large = false,
}: {
  item: RevealCard;
  side?: number;
  /** La carte est montrée en grand (révélation) : la grande image est proposée au navigateur. */
  large?: boolean;
}) {
  const sides = cardSides(item.card);
  const image = sides[Math.min(side, sides.length - 1)];
  const [broken, setBroken] = useState<string | null>(null);
  // La grande image n'a pas pu se charger (hors ligne, seule la `normal` est gardée) : on y revient.
  const [largeBroken, setLargeBroken] = useState<string | null>(null);
  if (!image || broken === image.normal) {
    return (
      <span className="carte-vide">
        <span>{revealName(item)}</span>
      </span>
    );
  }
  const sources = large && largeBroken !== image.normal ? largeSources(image) : undefined;
  return (
    <img
      className="carte-image"
      src={image.normal}
      srcSet={sources?.srcSet}
      sizes={sources?.sizes}
      alt=""
      width={488}
      height={680}
      draggable={false}
      onError={() => {
        if (sources) setLargeBroken(image.normal);
        else setBroken(image.normal);
      }}
    />
  );
}
