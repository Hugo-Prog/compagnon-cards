import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { displayName } from '../../../domain/cards/card';
import { CardBackFace } from '../FaceDownPile';
import { CardFace } from './CardFace';
import { RarityBackdrop, RarityFrame } from './RarityEffects';
import { cardSides, rarityLabel, type RevealCard } from './reveal-card';

/*
 * La révélation d'un booster, une carte à la fois, dans l'ordre de révélation (la rare ou la
 * mythique en dernier). La carte arrive face cachée, avec le dos de l'ouverture ; un toucher (ou
 * Entrée) la retourne, un autre passe à la suivante. Les effets de sa rareté n'apparaissent
 * qu'au retournement, autour d'elle ou derrière elle. Une carte recto verso, une fois révélée,
 * se retourne avec « Voir l'autre face », autant de fois qu'on veut.
 */

export function RevealView({
  cards,
  onFinish,
  onAnnounce,
}: {
  cards: readonly RevealCard[];
  /** Après la dernière carte : le résumé du booster. */
  onFinish: () => void;
  /** Ce que la zone d'annonce doit lire (lecteurs d'écran). */
  onAnnounce: (message: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [side, setSide] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const total = cards.length;
  const item = cards[index];
  const last = index + 1 >= total;

  // Le focus du clavier va à la carte : Entrée la retourne, puis passe à la suivante.
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);

  // L'image de la carte suivante se charge pendant qu'on regarde celle-ci.
  const nextImage = cardSides(cards[index + 1]?.card)[0]?.normal;
  useEffect(() => {
    if (nextImage === undefined || typeof Image === 'undefined') return;
    const preload = new Image();
    preload.src = nextImage;
  }, [nextImage]);

  if (!item) return null;
  const name = item.card ? displayName(item.card) : 'Carte inconnue';
  const label = rarityLabel(item.card?.rarity, item.rarity);
  const sides = cardSides(item.card).length;
  const position = `Carte ${String(index + 1)} sur ${String(total)}`;

  const onTap = () => {
    if (!revealed) {
      setRevealed(true);
      onAnnounce(`${label} : ${name}.`);
      return;
    }
    if (last) {
      onFinish();
      return;
    }
    setIndex(index + 1);
    setRevealed(false);
    setSide(0);
    onAnnounce(`Carte ${String(index + 2)} sur ${String(total)}, face cachée.`);
  };

  const otherSide = () => {
    const next = (side + 1) % sides;
    setSide(next);
    onAnnounce(`Face ${String(next + 1)} sur ${String(sides)} : ${name}.`);
  };

  let hint: string;
  if (!revealed) hint = 'Touche la carte pour la retourner';
  else if (last) hint = 'Touche la carte pour voir le résumé du booster';
  else hint = 'Touche la carte pour passer à la suivante';

  return (
    <section
      className={`revelation${revealed ? ' revelation--retournee' : ''}`}
      aria-label="Révélation des cartes"
      data-palier={revealed ? item.rarity.tier : undefined}
    >
      <div className="revelation__tete">
        <p className="revelation__rarete" data-palier={revealed ? item.rarity.tier : undefined}>
          {revealed ? label : 'Face cachée'}
        </p>
        <p className="revelation__position">{position}</p>
      </div>
      <div className="revelation__scene">
        {revealed && <RarityBackdrop key={`fond-${item.key}`} rarity={item.rarity} />}
        <div className="revelation__place">
          {revealed && <RarityFrame key={`cadre-${item.key}`} rarity={item.rarity} />}
          <button
            ref={button}
            type="button"
            className="revelation__carte"
            aria-label={
              revealed
                ? `${name}, ${label}. ${last ? 'Voir le résumé' : 'Carte suivante'}`
                : `${position}, face cachée : la retourner`
            }
            onClick={onTap}
          >
            {/* La clé rejoue l'arrivée de chaque nouvelle carte ; le bouton, lui, reste. */}
            <span key={item.key} className="revelation__entree">
              <span className={`carte3d${revealed ? ' carte3d--retournee' : ''}`}>
                <span className="carte3d__dos">
                  <CardBackFace back={item.back} />
                </span>
                <span className="carte3d__recto">
                  <span key={side} className="carte3d__face">
                    <CardFace item={item} side={side} />
                  </span>
                </span>
              </span>
            </span>
          </button>
        </div>
      </div>
      <div className="revelation__pied">
        {revealed && sides > 1 && (
          <div className="revelation__faces">
            <button
              type="button"
              className="button-secondary revelation__autre-face"
              onClick={otherSide}
            >
              <span aria-hidden="true">↻ </span>Voir l’autre face
            </button>
            <small>
              Face {side + 1} sur {sides}
            </small>
          </div>
        )}
        <ol className="revelation__points" aria-hidden="true">
          {cards.map((c, i) => (
            <li
              key={c.key}
              className={
                i < index || (i === index && revealed)
                  ? 'revelation__point revelation__point--vu'
                  : 'revelation__point'
              }
              style={{ '--i': i } as CSSProperties}
            />
          ))}
        </ol>
        <p className="revelation__aide">{hint}</p>
      </div>
    </section>
  );
}
