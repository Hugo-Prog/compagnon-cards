import { useState } from 'react';
import { displayName } from '../../../domain/cards/card';
import { cardSides, type RevealCard } from './reveal-card';

/*
 * La face visible d'une carte révélée : son image entière (format `normal`), telle quelle, sans
 * filtre ni effet. Une carte recto verso montre la face demandée. Sans image (données absentes,
 * image qui ne se charge pas), un cadre de l'appli avec le nom de la carte.
 */
export function CardFace({ item, side = 0 }: { item: RevealCard; side?: number }) {
  const sides = cardSides(item.card);
  const image = sides[Math.min(side, sides.length - 1)];
  const [broken, setBroken] = useState<string | null>(null);
  const name = item.card ? displayName(item.card) : 'Carte inconnue';
  if (!image || broken === image.normal) {
    return (
      <span className="carte-vide">
        <span>{name}</span>
      </span>
    );
  }
  return (
    <img
      className="carte-image"
      src={image.normal}
      alt=""
      width={488}
      height={680}
      draggable={false}
      onError={() => {
        setBroken(image.normal);
      }}
    />
  );
}
