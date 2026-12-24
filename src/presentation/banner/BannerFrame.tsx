import { useState, type CSSProperties, type ReactNode, type Ref } from 'react';

/*
 * La structure commune des grands bandeaux : celui d'une extension (`SetBanner`) et l'en-tête
 * des cinq onglets (`TabHeader`), illustré sur Mes cartes et Decks dès qu'ils ont du contenu. Un
 * seul gabarit et les mêmes classes CSS : la bande d'illustrations, le voile, la rangée de
 * boutons et le bloc de texte (pastille et surtitre, titre, crédit) restent identiques partout
 * (maquette v17 validée par Hugo, option A ; maquette v20, planche A).
 */

interface BannerFrameProps {
  /** L'élément du bandeau, pour le mesurer (recadrage d'une image, feuille du menu). */
  ref?: Ref<HTMLElement>;
  /** Les variantes du bandeau, après la classe « bandeau » : ton, illustré, compact… */
  modifiers?: readonly string[];
  /** Les variables CSS du bandeau (couleur, fond, titre, accent, police). */
  style?: CSSProperties | undefined;
  /** Ce qui passe sous le voile : une image, ou la bande d'illustrations qui défile. */
  media?: ReactNode;
  /** La rangée du haut : le retour à gauche, les boutons de l'écran à droite. */
  top?: ReactNode;
  /** Le contenu de la pastille ronde devant le surtitre (symbole, pictogramme). */
  badge?: ReactNode;
  surtitle: string;
  /** Le titre : du texte, ou un logo importé. */
  title: ReactNode;
  /** Identifiant du titre, pour la section qui le porte. */
  titleId: string;
  /**
   * Le niveau du titre : 2 dans une extension (le nom de l'appli est le titre de la page), 1 sur
   * les cinq onglets, dont l'en-tête porte le titre de la page.
   */
  level?: 1 | 2;
  /** Titre en capitales (le style de certaines fiches). */
  uppercase?: boolean;
  /** Le crédit des illustrations montrées (artistes, copyrights). */
  credit?: ReactNode;
}

export function BannerFrame({
  ref,
  modifiers = [],
  style,
  media,
  top,
  badge,
  surtitle,
  title,
  titleId,
  level = 2,
  uppercase = false,
  credit,
}: BannerFrameProps) {
  const Title = level === 1 ? 'h1' : 'h2';
  return (
    <header ref={ref} className={['bandeau', ...modifiers].join(' ')} style={style}>
      {media}
      <div className="bandeau__voile" aria-hidden="true" />
      <div className="bandeau__contenu">
        {/* Toujours là, même vide : le bloc de texte garde la même place d'un écran à l'autre. */}
        <div className="bandeau__haut">{top}</div>
        <div className="bandeau__bloc">
          <p className="bandeau__surtitre">
            {badge && <span className="bandeau__symbole">{badge}</span>}
            <span>{surtitle}</span>
          </p>
          <Title
            id={titleId}
            className={`bandeau__titre${uppercase ? ' bandeau__titre--capitales' : ''}`}
          >
            {title}
          </Title>
          {credit && <p className="bandeau__credit">{credit}</p>}
        </div>
      </div>
    </header>
  );
}

/**
 * Le crédit d'une bande d'illustrations : ce qu'elle montre et les copyrights de chaque ayant
 * droit restent visibles ; les artistes, trop nombreux pour une ligne, se déplient d'un toucher
 * et restent dans la même vue (CLAUDE.md).
 */
export function StripCredit({
  label,
  copyright,
  artists,
}: {
  /** Ce que montre la bande : « Cartes marquantes », « Illustrations de tes extensions »… */
  label: string;
  /** Les ayants droit de toutes les illustrations de la bande, puis Wizards. */
  copyright: string;
  /** Les artistes de toutes les illustrations de la bande, chacun une fois. */
  artists: readonly string[];
}) {
  const [shown, setShown] = useState(false);
  return (
    <>
      {label} · {copyright}{' '}
      <button
        type="button"
        className="bandeau__artistes"
        aria-expanded={shown}
        onClick={() => {
          setShown((v) => !v);
        }}
      >
        {shown
          ? 'Masquer les artistes'
          : `+ ${String(artists.length)} artiste${artists.length > 1 ? 's' : ''}`}
      </button>
      {shown && (
        <span className="bandeau__liste-artistes">Illustrations : {artists.join(', ')}</span>
      )}
    </>
  );
}
