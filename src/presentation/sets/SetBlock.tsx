import { memo, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { displayName } from '../../domain/cards/card';
import type { SetInfo } from '../../domain/sets/set-info';
import { setNameSize, shortSetName } from '../../domain/sets/set-name';
import { nightStyle, type SetStyle, type StyleFont } from '../../domain/sets/set-style';
import { isLimitedSet } from '../../domain/sets/select-sets';
import { specialSetKind } from '../../domain/sets/special-set';
import type { SetsDisplay } from '../app/appearance';
import { useOnline } from '../app/use-online';
import type { SetLookContext } from '../banner/set-look';
import { FONT_FAMILIES } from '../banner/style-fonts';
import { useImageShape } from '../banner/use-image-shape';
import { formatCardCount, formatReleaseDate, formatReleaseDateShort } from '../format';
import { useBlockIllustration, type BlockIllustration } from './use-block-illustration';

/*
 * Le bloc d'une extension dans l'écran Extensions (maquette v20, planches E et F) : une tuile ou
 * un bandeau illustré, avec son nom, son code, sa date, le crédit de l'illustration, ce qu'on y
 * possède et l'étoile des favorites. Un produit spécial (jetons, promotions…) n'est jamais
 * illustré : c'est un bloc bas, ou une tuile comme les autres là où elles sont côte à côte.
 */

/** Largeur des capitales et des minuscules d'une police, le romain des titres valant 1. */
const FONT_WIDTHS: Record<StyleFont, number> = {
  bangers: 0.9,
  cinzel: 1.25,
  michroma: 1.6,
  oranienbaum: 0.95,
  'marcellus-sc': 1.2,
};

/** Les couleurs et la police du bloc ; sans fiche de style, celles de la feuille extensions.css. */
function blockVariables(style: SetStyle | undefined): Record<string, string> | undefined {
  return style
    ? {
        '--bloc-rgb': style.gradient.join(' '),
        '--bloc-titre': style.title,
        '--bloc-accent': style.accent,
        ...(style.font ? { '--bloc-police': FONT_FAMILIES[style.font] } : {}),
      }
    : undefined;
}

const keptDecksLabel = (n: number) =>
  `${String(n)} deck${n > 1 ? 's' : ''} gardé${n > 1 ? 's' : ''}`;

/** « Ouvrir The Hobbit : tu as 102 cartes et 2 decks gardés » : le nom du lien, en entier. */
function linkLabel(name: string, owned: number, keptDecks: number): string {
  const has = [
    ...(owned > 0 ? [formatCardCount(owned)] : []),
    ...(keptDecks > 0 ? [keptDecksLabel(keptDecks)] : []),
  ];
  return has.length > 0 ? `Ouvrir ${name} : tu as ${has.join(' et ')}` : `Ouvrir ${name}`;
}

export interface SetBlockProps {
  set: SetInfo;
  /** L'adresse où mène le bloc. */
  to: string;
  display: SetsDisplay;
  /**
   * Vrai si les blocs sont côte à côte. En tuiles, un produit spécial y prend la forme et la
   * taille de ses voisines ; ailleurs, c'est un bloc bas.
   */
  sideBySide: boolean;
  /** Combien de cartes de cette extension sont dans « Mes cartes ». */
  owned: number;
  /** Combien de decks de cette extension sont gardés. */
  keptDecks: number;
  favorite: boolean;
  /**
   * Vrai dans l'onglet « Favorites » pour une extension dont on vient de retirer l'étoile : elle
   * reste affichée, avec une phrase sous sa rangée qui le dit.
   */
  justRemoved: boolean;
  onToggleFavorite: (set: SetInfo) => void;
  look: SetLookContext;
}

/** Une ligne de la liste des extensions. */
export const SetBlock = memo(function SetBlock(props: SetBlockProps) {
  const {
    set,
    to,
    display,
    sideBySide,
    owned,
    keptDecks,
    favorite,
    justRemoved,
    onToggleFavorite,
    look,
  } = props;
  const special = !isLimitedSet(set);
  const block = useRef<HTMLDivElement>(null);
  const illustration = useBlockIllustration(block, set, look, !special);
  const noteId = useId();
  const style = useMemo(
    () => (special ? undefined : nightStyle(look.sheet, look.prefs[set.code]?.style)),
    [special, look, set.code],
  );
  const name = shortSetName(set.name);
  const width = (style?.font ? FONT_WIDTHS[style.font] : 1) * (style?.uppercase ? 1.15 : 1);
  const kind = special ? specialSetKind(set) : undefined;
  const low = special && !(display === 'tuiles' && sideBySide);
  const form = low ? 'special' : display === 'bandeaux' ? 'bandeau' : 'tuile';
  const date =
    form === 'tuile' ? formatReleaseDate(set.releasedAt) : formatReleaseDateShort(set.releasedAt);
  const shown = illustration.state === 'found' ? illustration.shown : undefined;
  const pills = (owned > 0 ? 1 : 0) + (keptDecks > 0 ? 1 : 0);
  const online = useOnline();
  const load = useImageLoad(shown?.image, online);
  const shape = useImageShape(shown?.image);
  const visible = shown !== undefined && load.phase === 'loaded';

  return (
    <>
      <li className="ext-ligne">
        <div
          ref={block}
          className={`ext-bloc ext-bloc--${form}${special && !low ? ' ext-bloc--neutre' : ''}`}
          style={blockVariables(style)}
          data-code={set.code}
          data-pastilles={pills > 0 ? pills : undefined}
        >
          {!low && !visible && (
            <span className="ext-bloc__filigrane" aria-hidden="true">
              <img src={set.iconSvgUri} alt="" loading="lazy" />
            </span>
          )}
          {shown && load.phase !== 'failed' && (
            <img
              className={`ext-bloc__image${shape.tall ? ' ext-bloc__image--entiere' : ''}`}
              src={shown.image}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={(e) => {
                shape.onLoad(e);
                load.settle('loaded');
              }}
              onError={() => {
                load.settle('failed');
              }}
            />
          )}
          {visible && <span className="ext-bloc__voile" aria-hidden="true" />}
          <div className="ext-bloc__texte">
            <div className="ext-bloc__haut">
              <p className="ext-bloc__surtitre">
                {/* Symbole de l'extension fourni par Scryfall, affiché tel quel. */}
                <span className="ext-bloc__symbole">
                  <img src={set.iconSvgUri} alt="" width={14} height={14} loading="lazy" />
                </span>
                <span>
                  <strong>{set.code.toUpperCase()}</strong>
                  {' · '}
                  {date}
                  {' · '}
                  <span className="ext-bloc__compte">
                    {(low ? kind : undefined) ?? formatCardCount(set.cardCount)}
                  </span>
                </span>
              </p>
              <Link
                to={to}
                className="ext-bloc__lien"
                aria-label={linkLabel(set.name, owned, keptDecks)}
                title={name.endsWith('…') ? set.name : undefined}
              >
                <span
                  className="ext-bloc__nom"
                  data-taille={setNameSize(name, width, form === 'bandeau' ? 'bandeau' : 'tuile')}
                  data-capitales={style?.uppercase ? '' : undefined}
                >
                  {name}
                </span>
              </Link>
            </div>
            {/* La place du crédit est prise dès que l'illustration est choisie : rien ne bouge
              quand elle arrive. */}
            {!low && (
              <div className="ext-bloc__bas">
                {shown && (
                  <p className="ext-bloc__credit" aria-hidden={visible ? undefined : true}>
                    {displayName(shown.card)} · Illustration : {shown.artist} · {shown.copyright}
                  </p>
                )}
                {!visible && (
                  <p
                    className="ext-bloc__message"
                    data-attente={load.phase === 'loading' && shown ? '' : undefined}
                  >
                    {special
                      ? `Produit spécial${kind ? ` (${kind})` : ''} : pas d’illustration.`
                      : whyNoIllustration(illustration.state, load.phase, online)}
                  </p>
                )}
              </div>
            )}
          </div>
          {pills > 0 && (
            <div className="ext-bloc__pastilles">
              {owned > 0 && (
                <Pill kind="cartes" count={owned} label={formatCardCount(owned)}>
                  <path d="M7 3h9v12.5H7z" />
                  <path d="M4 6v11.5h9" />
                </Pill>
              )}
              {keptDecks > 0 && (
                <Pill kind="decks" count={keptDecks} label={keptDecksLabel(keptDecks)}>
                  <path d="M3 8h14v9H3z" />
                  <path d="M5 5h10M7 2.5h6" />
                </Pill>
              )}
            </div>
          )}
          <button
            type="button"
            className="ext-bloc__etoile"
            aria-pressed={favorite}
            aria-label={`Favorite : ${set.name}`}
            aria-describedby={justRemoved ? noteId : undefined}
            onClick={() => {
              onToggleFavorite(set);
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
              <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.6l6.1-.8z" />
            </svg>
          </button>
        </div>
      </li>
      {justRemoved && (
        <li className="ext-ligne ext-ligne--note">
          <p id={noteId} className="ext-ligne__note">
            « {set.name} » n’est plus une favorite. Elle reste affichée ici jusqu’à ce que tu
            changes d’onglet : touche de nouveau son étoile pour la remettre.
          </p>
        </li>
      )}
    </>
  );
});

/** Ce qu'on possède d'une extension : un pictogramme et un nombre, lus « 102 cartes ». */
function Pill({
  kind,
  count,
  label,
  children,
}: {
  kind: 'cartes' | 'decks';
  count: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <span
      role="img"
      className={`ext-bloc__pastille ext-bloc__pastille--${kind}`}
      aria-label={label}
      title={label}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" width="13" height="13">
        {children}
      </svg>
      {count.toLocaleString('fr-FR')}
    </span>
  );
}

type LoadPhase = 'loading' | 'loaded' | 'failed';

/**
 * Où en est l'image du bloc. Une autre illustration (une autre étoile) repart de zéro ; une image
 * qui n'est pas venue hors ligne est redemandée une fois le réseau revenu.
 */
function useImageLoad(image: string | undefined, online: boolean) {
  const [settled, setSettled] = useState<{ image: string; phase: LoadPhase; online: boolean }>();
  const known = settled?.image === image ? settled : undefined;
  const retry = known?.phase === 'failed' && !known.online && online;
  return {
    phase: known && !retry ? known.phase : ('loading' as LoadPhase),
    settle: (phase: LoadPhase) => {
      if (image !== undefined) setSettled({ image, phase, online });
    },
  };
}

/** La phrase d'un bloc sans illustration à l'écran : elle dit pourquoi, et ce qui la fera venir. */
function whyNoIllustration(
  state: BlockIllustration['state'],
  phase: LoadPhase,
  online: boolean,
): string {
  switch (state) {
    case 'unknown':
      return '';
    case 'no-cards':
      return online
        ? 'Ouvre l’extension pour voir son illustration ici.'
        : 'Hors ligne : ouvre l’extension avec du réseau pour voir son illustration.';
    case 'none':
      return 'Pas d’illustration seule pour cette extension.';
    case 'found':
      if (phase !== 'failed') return 'Illustration en cours de chargement…';
      return online
        ? 'L’illustration n’a pas pu être chargée.'
        : 'Hors ligne : l’illustration viendra à la prochaine connexion.';
  }
}
