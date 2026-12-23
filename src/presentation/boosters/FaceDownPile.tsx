import { useState, type CSSProperties } from 'react';
import type { CardBack } from '../../domain/boosters/card-back';

/*
 * Les cartes d'un booster ouvert, face cachée, en paquet : elles attendent d'être révélées.
 * Chaque carte montre son dos (celui que donne Scryfall, sinon le dos dessiné « CC » de
 * l'appli). La première à révéler est sur le dessus.
 */

/** Une carte du paquet : sa clé (stable) et son dos. */
export interface PileCard {
  key: string;
  back: CardBack;
}

/** Le dos d'une carte ; si son image ne se charge pas (hors ligne), le dos dessiné. */
export function CardBackFace({ back }: { back: CardBack }) {
  const [broken, setBroken] = useState(false);
  if (back.kind === 'image' && !broken) {
    return (
      <img
        className="dos__image"
        src={back.url}
        alt=""
        draggable={false}
        onError={() => {
          setBroken(true);
        }}
      />
    );
  }
  return (
    <span className="dos__dessin">
      <span>CC</span>
    </span>
  );
}

/**
 * Le paquet. `decorative` : il est dessiné dans un bouton qui dit déjà ce qu'il contient, les
 * lecteurs d'écran ne le lisent donc pas une seconde fois.
 */
export function FaceDownPile({
  cards,
  decorative = false,
}: {
  cards: readonly PileCard[];
  decorative?: boolean;
}) {
  // Le dessus du paquet est le dernier élément dessiné : on dessine donc à rebours.
  const fromBottom = [...cards].reverse();
  const naming = decorative
    ? ({ 'aria-hidden': true } as const)
    : ({
        role: 'img',
        'aria-label': `${String(cards.length)} cartes face cachée, prêtes à être révélées`,
      } as const);
  return (
    <span className="paquet" {...naming}>
      {fromBottom.map((card, i) => (
        <span
          key={card.key}
          className="paquet__carte"
          style={{ '--n': i, '--total': cards.length } as CSSProperties}
        >
          <CardBackFace back={card.back} />
        </span>
      ))}
    </span>
  );
}
