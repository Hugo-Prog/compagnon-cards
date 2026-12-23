import { useEffect, useState, type CSSProperties } from 'react';
import type { SachetArt } from '../../domain/boosters/sachet-art';
import { artistOf } from '../../domain/cards/card';
import { backdropForCard, copyrightOf } from '../../domain/game/card-backdrop';
import type { SetStyle } from '../../domain/sets/set-style';
import { bannerVariables } from '../banner/set-look';
import { loadStyleFont } from '../banner/style-fonts';
import { WaxSeal } from './WaxSeal';

/*
 * Le sachet d'un booster simulé : un dessin original de l'appli, qui n'imite aucun emballage
 * officiel (ni logo, ni marque). Soudures métalliques dentelées en haut et en bas, bande
 * « COMPAGNON CARDS », fenêtre avec l'illustration seule d'une carte de l'extension sous un
 * dégradé et son crédit (artiste et copyright, dans la même vue, comme le veut CLAUDE.md), puis
 * le symbole et le titre de l'extension dans la police et les couleurs de sa fiche.
 */

/** Nombre de dents d'une soudure. */
const TEETH = 18;

/** Le contour dentelé d'une soudure (`clip-path`), dents vers le haut ou vers le bas. */
function teeth(edge: 'haut' | 'bas'): string {
  const points: string[] = [];
  for (let i = 0; i <= TEETH * 2; i += 1) {
    const x = ((i / (TEETH * 2)) * 100).toFixed(2);
    const deep = i % 2 === 1;
    if (edge === 'haut') points.push(`${x}% ${deep ? '45%' : '0%'}`);
    else points.push(`${x}% ${deep ? '55%' : '100%'}`);
  }
  return edge === 'haut'
    ? `polygon(${points.join(', ')}, 100% 100%, 0% 100%)`
    : `polygon(${points.join(', ')}, 100% 0%, 0% 0%)`;
}

const SEAM_TOP: CSSProperties = { clipPath: teeth('haut') };
const SEAM_BOTTOM: CSSProperties = { clipPath: teeth('bas') };

export interface SachetProps {
  /** Ce que montre la fenêtre : une carte (illustration seule) ou l'image de la personne. */
  art: SachetArt | undefined;
  /** L'image importée par la personne (« Mon image »), si elle en a une. */
  ownImage?: string | undefined;
  setCode: string;
  setName: string;
  /** Le symbole de l'extension (Scryfall), affiché tel quel sur une pastille claire. */
  iconSvgUri?: string | undefined;
  /** Le style de l'extension : police, couleurs du titre, du dégradé et de l'accent. */
  style: SetStyle;
  /** Vrai pour une extension Universes Beyond (copyright de l'ayant droit). */
  universesBeyond: boolean;
  /** Le nombre de cartes du booster (14 pour un Play Booster). */
  cardCount: number;
  /** Vrai pour un booster déjà ouvert : il perd sa bande du haut. */
  opened?: boolean | undefined;
  /** Vrai quand les animations jouent : le métal des soudures brille. */
  animated?: boolean | undefined;
  /**
   * Un sceau de cire ferme le haut du booster : le nombre de touchers qu'il a déjà reçus (il
   * se fissure à chacun). Absent : pas de sceau.
   */
  seal?: number | undefined;
}

/** L'illustration de la fenêtre et son crédit. */
export interface SachetWindow {
  image: string;
  credit: string | null;
}

/**
 * Ce que montre la fenêtre du sachet (et le bandeau du bilan) ; rien pour une carte sans
 * artiste connu (CLAUDE.md).
 */
export function sachetWindow(
  props: Pick<SachetProps, 'art' | 'ownImage' | 'setName' | 'setCode' | 'universesBeyond'>,
): SachetWindow | undefined {
  const { art, ownImage, setName, setCode, universesBeyond } = props;
  if (!art) return undefined;
  if (art.kind === 'image') return ownImage ? { image: ownImage, credit: null } : undefined;
  const { card } = art;
  const backdrop = backdropForCard(card, setName, universesBeyond, setCode);
  const artist = artistOf(card);
  if (backdrop?.kind !== 'illustration' || artist === undefined) return undefined;
  const copyright = copyrightOf(universesBeyond || card.securityStamp === 'triangle', setName, [
    card.set,
    setCode,
  ]);
  return { image: backdrop.image, credit: `Illustration : ${artist} · ${copyright}` };
}

export function Sachet(props: SachetProps) {
  const { setName, iconSvgUri, style, cardCount, opened = false, animated = false, seal } = props;
  const shown = sachetWindow(props);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    if (style.font) loadStyleFont(style.font);
  }, [style.font]);
  const image = shown && shown.image !== broken ? shown : undefined;

  const classes = ['sachet'];
  if (opened) classes.push('sachet--ouvert');
  if (animated) classes.push('sachet--anime');

  return (
    <div className={classes.join(' ')} style={bannerVariables(style)}>
      <span className="sachet__ombre" aria-hidden="true" />
      {!opened && (
        <div className="sachet__haut" aria-hidden="true">
          <span className="sachet__soudure" style={SEAM_TOP} />
          <span className="sachet__bande">COMPAGNON CARDS</span>
        </div>
      )}
      {!opened && seal !== undefined && <WaxSeal touches={seal} />}
      <div className="sachet__corps">
        <span className="sachet__pointilles" aria-hidden="true" />
        <div className="sachet__fenetre">
          {image && (
            <img
              className="sachet__image"
              src={image.image}
              alt=""
              draggable={false}
              onError={() => {
                setBroken(image.image);
              }}
            />
          )}
          <span className="sachet__degrade" aria-hidden="true" />
          {image?.credit && <p className="sachet__credit">{image.credit}</p>}
        </div>
        <div className="sachet__titres">
          {iconSvgUri && (
            <span className="sachet__symbole">
              <img src={iconSvgUri} alt="" width={20} height={20} draggable={false} />
            </span>
          )}
          <strong className={`sachet__titre${style.uppercase ? ' sachet__titre--capitales' : ''}`}>
            {setName}
          </strong>
          <span className="sachet__mention">Booster simulé · {String(cardCount)} cartes</span>
        </div>
      </div>
      <span
        className="sachet__soudure sachet__soudure--bas"
        style={SEAM_BOTTOM}
        aria-hidden="true"
      />
    </div>
  );
}
