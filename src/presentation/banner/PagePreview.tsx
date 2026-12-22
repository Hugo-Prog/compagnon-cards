import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { displayName, frontImages, type Card } from '../../domain/cards/card';
import type { SetStyle } from '../../domain/sets/set-style';
import { MainNav } from '../app/Layout';
import { useCardZoom } from '../cards/card-zoom';
import type { ImageFrame } from './banner-prefs';
import { BannerFrame } from './FramedImage';
import { moveFrame, type Size } from './image-framing';
import { ScreenBackdrop } from './ScreenBackdrop';
import { bannerVariables } from './set-look';

/** Ce que l'aperçu reprend de la page de l'extension. */
export interface PreviewPage {
  /** Le retour en haut à gauche (« Extensions »). */
  back: string;
  surtitle: string;
  title: string;
  /** L'adresse du symbole de l'extension (Scryfall), posé tel quel sur sa pastille. */
  symbol: string | undefined;
  /** Le logo importé montré à la place du titre. */
  logo: string | undefined;
  /** Bandeau plus bas (un lot). */
  compact: boolean;
  /** Les cartes de l'extension, si elles sont chargées. */
  cards: readonly Card[] | undefined;
}

/** Les trois boutons du haut du bandeau : rechercher, hors ligne, bandeau. */
const BUTTONS = [
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </>,
  <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-9 9" />
  </>,
];

/** Combien de cartes poser dans l'aperçu : de quoi remplir l'écran, pas plus. */
const CARDS_SHOWN = { wide: 72, narrow: 12 };
/** Des gabarits neutres, tant que les cartes ne sont pas chargées. */
const BLANKS = Array.from({ length: 24 }, (_, i) => i);

/** Le pas d'une flèche du clavier, en pixels de l'écran montré. */
const KEY_STEP = 24;
const KEY_MOVES: Record<string, readonly [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

/**
 * L'aperçu de la fenêtre « Cadrer mon image » : la page de l'extension telle qu'elle est sur cet
 * écran (mêmes classes, mêmes feuilles de style, à la taille de l'écran), réduite pour tenir dans
 * la fenêtre. « Mon image » y passe par le code du vrai rendu (`ScreenBackdrop`, `BannerFrame`) :
 * l'aperçu ne peut pas mentir. On y déplace l'image au doigt, à la souris ou aux flèches.
 */
export function PagePreview({
  image,
  frame,
  ratio,
  style,
  page,
  size,
  wide,
  seeThrough,
  onChange,
}: {
  image: string;
  frame: ImageFrame;
  /** Largeur / hauteur de l'image, une fois mesurée. */
  ratio: number | undefined;
  style: SetStyle;
  page: PreviewPage;
  /** La taille de la page montrée : celle de l'écran. */
  size: Size;
  /** Ordinateur (menu à gauche, hors de l'aperçu) ou téléphone (barre du bas). */
  wide: boolean;
  /** Les cartes laissent voir l'image derrière elles (simple aide de l'aperçu). */
  seeThrough: boolean;
  onChange: (frame: ImageFrame) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const zoom = useCardZoom();
  // L'échelle de la réduction : la largeur de l'aperçu sur celle de la page.
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 0 && size.width > 0) setScale(width / size.width);
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [size.width]);

  const screen = frame.format === 'ecran';
  /** La zone où vit l'image, en pixels de la page : tout l'écran, ou le bandeau. */
  const zone = (): Size => {
    if (screen) return size;
    const el = header.current;
    return el && el.offsetWidth > 0 && el.offsetHeight > 0
      ? { width: el.offsetWidth, height: el.offsetHeight }
      : { width: size.width, height: size.height / 3 };
  };
  const move = (from: ImageFrame, dx: number, dy: number) => {
    if (ratio === undefined) return;
    onChange(moveFrame(from, ratio, zone(), dx, dy));
  };

  // Le glissement en cours : d'où il est parti, et le cadrage qu'il avait alors.
  const drag = useRef<{ x: number; y: number; frame: ImageFrame } | null>(null);
  const cards = page.cards?.slice(0, wide ? CARDS_SHOWN.wide : CARDS_SHOWN.narrow);
  const classes = ['bandeau', `bandeau--${style.tone}`, 'bandeau--illustre'];
  if (page.compact) classes.push('bandeau--compact');
  if (screen) classes.push('bandeau--ecran');

  return (
    <div
      ref={box}
      className={`cadrage__ecran cadrage__ecran--${frame.format}`}
      style={
        {
          '--page-l': String(size.width),
          '--page-h': String(size.height),
          '--echelle': String(scale),
        } as CSSProperties
      }
      tabIndex={0}
      role="group"
      aria-label="Aperçu de cet écran : fais glisser l’image, ou déplace-la avec les flèches"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, frame };
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (!start) return;
        move(start.frame, (e.clientX - start.x) / scale, (e.clientY - start.y) / scale);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(e) => {
        const step = KEY_MOVES[e.key];
        if (!step) return;
        e.preventDefault();
        move(frame, step[0], step[1]);
      }}
    >
      <div
        className="cadrage-page"
        inert
        aria-hidden="true"
        style={{
          width: `${String(size.width)}px`,
          height: `${String(size.height)}px`,
          transform: `scale(${String(scale)})`,
        }}
      >
        {screen && (
          <ScreenBackdrop
            image={image}
            frame={frame}
            ratio={ratio}
            style={style}
            className="cadrage-page__fond"
          />
        )}
        <div className="layout__main cadrage-page__contenu">
          <header ref={header} className={classes.join(' ')} style={bannerVariables(style)}>
            {!screen && <BannerFrame image={image} frame={frame} ratio={ratio} />}
            <div className="bandeau__voile" />
            <div className="bandeau__contenu">
              <div className="bandeau__haut">
                <a>← {page.back}</a>
                {BUTTONS.map((icon, i) => (
                  <button key={i} type="button" className="bandeau__menu" tabIndex={-1}>
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {icon}
                    </svg>
                  </button>
                ))}
              </div>
              <div className="bandeau__bloc">
                <p className="bandeau__surtitre">
                  {page.symbol !== undefined && (
                    // Symbole de l'extension fourni par Scryfall, affiché tel quel sur sa pastille.
                    <span className="bandeau__symbole">
                      <img src={page.symbol} alt="" width={20} height={20} />
                    </span>
                  )}
                  <span>{page.surtitle}</span>
                </p>
                <h2
                  className={`bandeau__titre${style.uppercase ? ' bandeau__titre--capitales' : ''}`}
                >
                  {page.logo !== undefined ? (
                    <img className="bandeau__logo" src={page.logo} alt="" />
                  ) : (
                    page.title
                  )}
                </h2>
              </div>
              {!screen && (
                <span className="cadrage-page__etiquette cadrage-page__etiquette--glisser">
                  <DragIcon /> Fais glisser l’image
                </span>
              )}
            </div>
          </header>
          <div className="extension-onglets">
            <a aria-current="page">Galerie</a>
            <a>Mes cartes</a>
            <a>Decks</a>
          </div>
          <div className="gallery">
            <div className="gallery__barre-compte">
              <p className="gallery__count">
                {cards
                  ? `${String(page.cards?.length ?? 0)} cartes sur ${String(page.cards?.length ?? 0)}`
                  : 'Cartes en chargement'}
              </p>
              <div className="zoom-cartes">
                <button type="button" className="zoom-cartes__bouton" tabIndex={-1}>
                  −
                </button>
                <input type="range" min={0} max={4} value={zoom} readOnly tabIndex={-1} />
                <button type="button" className="zoom-cartes__bouton" tabIndex={-1}>
                  +
                </button>
              </div>
            </div>
            <div
              className={`cadrage-page__cartes${screen ? ' cadrage-page__cartes--zone' : ''}${
                screen && seeThrough ? ' cadrage-page__cartes--transparentes' : ''
              }`}
            >
              {screen && (
                <span className="cadrage-page__etiquette cadrage-page__etiquette--mention">
                  Ici, les cartes cachent l’image
                </span>
              )}
              <ul className="gallery__grid" data-zoom={zoom}>
                {cards
                  ? cards.map((card) => <PreviewCard key={card.id} card={card} large={zoom >= 2} />)
                  : BLANKS.map((i) => (
                      <li key={i} className="gallery__item">
                        <span className="gallery__link">
                          <span className="gallery__placeholder cadrage-page__gabarit" />
                        </span>
                      </li>
                    ))}
              </ul>
            </div>
          </div>
        </div>
        {!wide && <MainNav pathname="/" search="" />}
        {screen && (
          <span className="cadrage-page__etiquette cadrage-page__etiquette--glisser cadrage-page__etiquette--bas">
            <DragIcon /> Fais glisser l’image
          </span>
        )}
      </div>
    </div>
  );
}

/** Une carte de l'aperçu : l'image entière de la carte, jamais recadrée, comme dans la galerie. */
function PreviewCard({ card, large }: { card: Card; large: boolean }) {
  const images = frontImages(card);
  return (
    <li className="gallery__item">
      <span className="gallery__link">
        {images ? (
          <img
            src={large ? images.normal : images.small}
            alt=""
            width={146}
            height={204}
            loading="lazy"
            draggable={false}
          />
        ) : (
          <span className="gallery__placeholder">{displayName(card)}</span>
        )}
      </span>
    </li>
  );
}

/** Les quatre flèches de « Fais glisser l'image ». */
function DragIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />
    </svg>
  );
}
