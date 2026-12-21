import { useState, type ReactNode } from 'react';
import { displayName } from '../../domain/cards/card';
import { WIZARDS_COPYRIGHT } from '../../domain/game/card-backdrop';
import type { SetLook, ShownIllustration } from './set-look';

/** Au plus autant d'illustrations côte à côte (trois seulement sur téléphone, en CSS). */
const MAX_TILES = 4;

/** Les ayants droit des illustrations montrées, chacun une fois, puis Wizards. */
export function mosaicCopyright(shown: readonly ShownIllustration[]): string {
  const holders = [
    ...new Set(
      shown
        .map((s) =>
          s.copyright
            .replace(`, ${WIZARDS_COPYRIGHT}`, '')
            .replace(`${WIZARDS_COPYRIGHT}, `, '')
            .replace(WIZARDS_COPYRIGHT, ''),
        )
        .filter((h) => h !== ''),
    ),
  ];
  return [...holders, WIZARDS_COPYRIGHT].join(', ');
}

/**
 * Le bandeau d'un écran qui réunit plusieurs extensions (Mes cartes, Decks) : leurs
 * illustrations côte à côte, à droite, sous un dégradé de la couleur de l'appli. Le crédit
 * reste dans la même vue : les ayants droit, et les artistes d'un toucher.
 */
export function MosaicBanner({
  looks,
  surtitle,
  title,
  titleId,
  actions,
}: {
  looks: readonly SetLook[];
  surtitle: string;
  title: string;
  titleId: string;
  actions?: ReactNode;
}) {
  const [artistsShown, setArtistsShown] = useState(false);
  const shown = looks
    .map((l) => l.shown)
    .filter((s): s is ShownIllustration => s !== undefined)
    .slice(0, MAX_TILES);
  return (
    <header className={`bandeau mosaique${shown.length > 0 ? ' bandeau--illustre' : ''}`}>
      {shown.length > 0 && (
        <div className="mosaique__piste" aria-hidden="true">
          {shown.map((s) => (
            <img key={s.card.id} src={s.image} alt="" />
          ))}
        </div>
      )}
      <div className="bandeau__voile" aria-hidden="true" />
      <div className="bandeau__contenu">
        {actions && <div className="bandeau__haut mosaique__haut">{actions}</div>}
        <div className="bandeau__bloc">
          <p className="bandeau__surtitre">{surtitle}</p>
          <h2 id={titleId} className="bandeau__titre">
            {title}
          </h2>
          {shown.length > 0 && (
            <p className="bandeau__credit">
              Illustrations de tes extensions · {mosaicCopyright(shown)}
              <button
                type="button"
                className="bandeau__artistes"
                aria-expanded={artistsShown}
                onClick={() => {
                  setArtistsShown((v) => !v);
                }}
              >
                {artistsShown
                  ? 'Masquer les artistes'
                  : `+ ${String(shown.length)} artiste${shown.length > 1 ? 's' : ''}`}
              </button>
              {artistsShown && (
                <span className="bandeau__liste-artistes">
                  Illustrations :{' '}
                  {shown.map((s) => `${displayName(s.card)} par ${s.artist}`).join(' · ')}
                </span>
              )}
            </p>
          )}
        </div>
      </div>
    </header>
  );
}
