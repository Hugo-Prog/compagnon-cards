import type { ReactNode } from 'react';
import { displayName, frontImages, type Card } from '../../domain/cards/card';

/*
 * Les grilles où l'on choisit un fond (favorites du bandeau et de la Partie, carte choisie) ne
 * montrent que les illustrations : l'`art_crop` de Scryfall, telle quelle, sans retouche ni
 * filtre (CLAUDE.md, « Images des cartes »). Le nom de l'artiste est écrit sous chaque
 * illustration, et le copyright dans le pied de la grille : ils restent dans la même vue.
 */

/**
 * L'illustration seule d'une carte, ou undefined si la carte doit être montrée entière : sans
 * artiste connu, c'est la ligne du bas de la carte qui le nomme (CLAUDE.md).
 */
export function illustrationOf(card: Card): string | undefined {
  if (card.artist === undefined) return undefined;
  const art = frontImages(card)?.artCrop;
  return art === undefined || art === '' ? undefined : art;
}

export function IllustrationTile(props: {
  card: Card;
  /** Le nom du bouton qui couvre l'illustration : ce que fait un toucher, puis la carte. */
  label: string;
  onClick: () => void;
  /** Bouton à bascule (étoiler) : pressé ou non. */
  pressed?: boolean | undefined;
  /** La carte retenue en ce moment : un liseré autour de l'illustration, jamais dessus. */
  current?: boolean | undefined;
  /** Une étoile ronde dans le coin, qui dit si le bouton est pressé. */
  star?: boolean | undefined;
  /** Une commande posée sur le coin de l'illustration (l'étoile de la Partie). */
  children?: ReactNode;
}) {
  const { card } = props;
  const name = displayName(card);
  const art = illustrationOf(card);
  const images = frontImages(card);
  return (
    <li className="illustrations__tuile">
      <div className="illustrations__zone">
        <button
          type="button"
          className="illustrations__bouton"
          aria-pressed={props.pressed}
          aria-current={props.current ? 'true' : undefined}
          aria-label={props.label}
          onClick={props.onClick}
        >
          <span className={`illustrations__cadre${art ? '' : ' illustrations__cadre--entiere'}`}>
            {art ? (
              // Illustration seule servie par Scryfall, sans retouche : elle remplit le cadre.
              <img src={art} alt="" loading="lazy" decoding="async" draggable={false} />
            ) : images ? (
              // Carte entière, jamais rognée : son artiste et son copyright restent lisibles.
              <img src={images.small} alt="" loading="lazy" decoding="async" draggable={false} />
            ) : (
              <span className="illustrations__vide">{name}</span>
            )}
          </span>
          {props.star && (
            <span className="illustrations__etoile" aria-hidden="true">
              {props.pressed ? '★' : '☆'}
            </span>
          )}
        </button>
        {props.children}
      </div>
      <strong className="illustrations__nom">{name}</strong>
      {card.artist !== undefined && (
        <small className="illustrations__artiste">Illustration : {card.artist}</small>
      )}
    </li>
  );
}

/** Le pied d'une grille d'illustrations : ce qu'on voit, et le copyright de ces illustrations. */
export function IllustrationsFooter({ copyright }: { copyright: string }) {
  return <p className="illustrations__pied">Illustrations seules, non modifiées · {copyright}</p>;
}
