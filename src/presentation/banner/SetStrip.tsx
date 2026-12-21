import type { ReactNode } from 'react';
import { displayName } from '../../domain/cards/card';
import { bannerVariables, type SetLook } from './set-look';
import { useImageShape } from './use-image-shape';

/**
 * Le bandeau d'une extension en petit, pour les écrans qui en réunissent plusieurs : son
 * illustration (celle de son bandeau), sa couleur, sa police, son symbole, et le crédit de
 * l'illustration sur l'image même (CLAUDE.md). Sans illustration : sa couleur seule.
 */
export function SetStrip({
  look,
  name,
  icon,
  meta,
  trailing,
}: {
  look: SetLook;
  name: string;
  icon: string | undefined;
  /** Sous le titre, à côté du code : « 2 lots », « 1 deck »… */
  meta: string;
  /** À droite (chevron d'une section repliable). */
  trailing?: ReactNode;
}) {
  const { style, shown } = look;
  const shape = useImageShape(shown?.image);
  const classes = ['ext-bandeau', `bandeau--${style.tone}`];
  if (shown) classes.push('ext-bandeau--illustre');
  return (
    <span className={classes.join(' ')} style={bannerVariables(style)}>
      {shown && (
        <img
          className={`ext-bandeau__image${shape.tall ? ' ext-bandeau__image--entiere' : ''}`}
          src={shown.image}
          alt=""
          loading="lazy"
          onLoad={shape.onLoad}
        />
      )}
      <span className="ext-bandeau__voile" aria-hidden="true" />
      <span className="ext-bandeau__contenu">
        <span className="ext-bandeau__surtitre">
          {icon && (
            <span className="bandeau__symbole ext-bandeau__symbole">
              {/* Symbole de l'extension fourni par Scryfall, affiché tel quel. */}
              <img src={icon} alt="" width={16} height={16} loading="lazy" />
            </span>
          )}
          {look.code.toUpperCase()} · {meta}
        </span>
        <span
          className={`ext-bandeau__titre${style.uppercase ? ' bandeau__titre--capitales' : ''}`}
        >
          {name}
        </span>
        {shown && (
          <span className="ext-bandeau__credit">
            {displayName(shown.card)} · Illustration : {shown.artist} — {shown.copyright}
          </span>
        )}
      </span>
      {trailing}
    </span>
  );
}
