import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { rarityLegend } from '../../../domain/boosters/reveal-rarity';
import { displayName, type Card } from '../../../domain/cards/card';
import { CardSheet } from '../../cards/CardSheet';
import { CardFace } from './CardFace';
import { RarityFrame } from './RarityEffects';
import { cardSides, legendLabel, rarityLabel, type RevealCard } from './reveal-card';
import { fitSummaryGrid, type SummaryGridFit } from './summary-grid';
import { useTapGuard } from './tap-guard';

/*
 * Le résumé d'un booster : ses cartes en grille, qui arrivent en cascade, chacune avec l'effet
 * de sa rareté autour d'elle (jamais sur elle). Toucher une carte ouvre sa fiche ; une carte
 * recto verso se retourne avec son bouton. En bas : « Revoir une à une » et le booster suivant
 * (ou le bilan, après le dernier). Tout cela arrive là où l'on vient d'appuyer, sur « Tout
 * dévoiler » ou sur la dernière carte : un appui trop rapproché de l'arrivée du résumé ne
 * compte pas, ni sur ses boutons ni sur ses cartes (`tap-guard`).
 *
 * Tout tient dans l'écran, sans faire défiler (retour de Hugo, 24 décembre 2026 : sur son
 * téléphone la page défilait, et les deux boutons du bas ne se voyaient pas) : l'écran a la
 * hauteur de la fenêtre, les boutons restent en bas, et la grille range ses cartes dans la place
 * qui reste (`summary-grid`) : plus de colonnes et des cartes plus petites sur un écran bas.
 * Les cartes restent entières, à leurs proportions. Si elles devaient passer sous la largeur
 * minimale, la grille seule défile, les boutons toujours en vue.
 */

/**
 * La plus petite largeur d'une carte du résumé, en rem : celle d'une cible tactile (44 px). Une
 * carte est un bouton, qui ouvre sa fiche ; plus étroite, elle ne se toucherait plus sûrement,
 * et son illustration ne se reconnaîtrait plus.
 */
const MIN_CARD_REM = 2.75;
/** La plus grande, en rem : au-delà, quatorze cartes ne gagnent rien à grandir encore. */
const MAX_CARD_REM = 10;

const pixels = (value: string) => Number.parseFloat(value) || 0;

/**
 * Le rangement des cartes dans la place libre de la grille, mesurée à l'écran et suivie quand
 * elle change (fenêtre, téléphone qui tourne, polices qui arrivent). `flips` dit, d'une lettre
 * par carte, lesquelles ont un bouton « autre face ». `null` tant que rien n'est mesuré, ou sans
 * écran (tests) : la feuille de style range alors les cartes sur quatre colonnes.
 */
function useSummaryGrid(grid: RefObject<HTMLUListElement | null>, flips: string) {
  const [fit, setFit] = useState<SummaryGridFit | null>(null);
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return undefined;
    const measure = () => {
      const style = getComputedStyle(element);
      const width = element.clientWidth - pixels(style.paddingLeft) - pixels(style.paddingRight);
      const height = element.clientHeight - pixels(style.paddingTop) - pixels(style.paddingBottom);
      if (width <= 0 || height <= 0) return;
      const rem = pixels(getComputedStyle(document.documentElement).fontSize) || 16;
      // La place d'un bouton « autre face » sous sa carte : sa hauteur et l'écart qui l'en sépare.
      const flip = element.querySelector<HTMLElement>('.resume__autre-face');
      const flipHeight =
        flip?.parentElement instanceof HTMLElement
          ? flip.offsetHeight + pixels(getComputedStyle(flip.parentElement).rowGap)
          : 0;
      const next = fitSummaryGrid({
        flips: Array.from({ length: flips.length }, (_, i) => flips.charAt(i) === '1'),
        width,
        height,
        columnGap: pixels(style.columnGap),
        rowGap: pixels(style.rowGap),
        flipHeight,
        minCardWidth: MIN_CARD_REM * rem,
        maxCardWidth: MAX_CARD_REM * rem,
      });
      setFit((previous) =>
        previous?.columns === next.columns &&
        previous.cardWidth === next.cardWidth &&
        previous.fits === next.fits
          ? previous
          : next,
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [grid, flips]);
  return fit;
}

export function BoosterSummary({
  cards,
  nextLabel,
  onReview,
  onNext,
}: {
  cards: readonly RevealCard[];
  /** « Booster 2 sur 6 » (le prochain à ouvrir), ou « Voir le bilan » après le dernier. */
  nextLabel: string;
  onReview: () => void;
  onNext: () => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const fit = useSummaryGrid(
    grid,
    cards.map((item) => (cardSides(item.card).length > 1 ? '1' : '0')).join(''),
  );
  const legend = rarityLegend(cards.map((c) => c.rarity));
  // Faux juste après l'arrivée du résumé : le second appui d'un double appui sur « Tout
  // dévoiler » ou sur la dernière carte ne passe pas au booster suivant, ne relance pas la
  // révélation, et n'ouvre la fiche d'aucune carte.
  const tapReady = useTapGuard(0);

  // On arrive sur le résumé : le focus va à son titre, pour le lire puis parcourir les cartes.
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  // Les cartes connues, pour passer de l'une à l'autre dans la fiche.
  const known = cards.filter((c): c is RevealCard & { card: Card } => c.card !== undefined);
  const openIndex = known.findIndex((c) => c.key === openKey);
  const opened = known[openIndex];
  const neighbour = (i: number) => {
    const item = known[i];
    return item
      ? {
          card: item.card,
          open: () => {
            setOpenKey(item.key);
          },
        }
      : undefined;
  };

  return (
    <section
      className="resume"
      aria-labelledby="resume-titre"
      data-appui={tapReady ? 'pret' : 'attente'}
    >
      <h2 id="resume-titre" ref={title} tabIndex={-1} className="visually-hidden">
        Les {cards.length} cartes du booster
      </h2>
      <ul className="resume__legende" aria-label="Raretés du booster">
        {legend.map(({ group, count }) => (
          <li key={group}>
            <span className={`resume__pastille resume__pastille--${group}`} aria-hidden="true" />
            {legendLabel(group, count)}
          </li>
        ))}
      </ul>
      <ul
        ref={grid}
        className="resume__grille"
        data-rangement={fit ? (fit.fits ? 'ajuste' : 'defile') : undefined}
        style={
          fit
            ? ({
                '--colonnes': fit.columns,
                '--carte-l': `${String(fit.cardWidth)}px`,
              } as CSSProperties)
            : undefined
        }
      >
        {cards.map((item, i) => (
          <SummaryTile
            key={item.key}
            item={item}
            index={i}
            tapReady={tapReady}
            onOpen={
              item.card
                ? () => {
                    setOpenKey(item.key);
                  }
                : undefined
            }
          />
        ))}
      </ul>
      <p className="resume__aide">
        Touche une carte pour la voir en grand. Elles sont déjà rangées dans le lot du scellé.
      </p>
      <div className="resume__actions">
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            if (tapReady) onReview();
          }}
        >
          Revoir une à une
        </button>
        <button
          type="button"
          className="resume__suivant"
          onClick={() => {
            if (tapReady) onNext();
          }}
        >
          {nextLabel} <span aria-hidden="true">→</span>
        </button>
      </div>
      {opened && (
        <CardSheet
          card={opened.card}
          onClose={() => {
            setOpenKey(null);
          }}
          previous={neighbour(openIndex - 1)}
          next={neighbour(openIndex + 1)}
          position={`${String(openIndex + 1)} / ${String(known.length)}`}
        />
      )}
    </section>
  );
}

/** Une carte du résumé : son image, l'effet de sa rareté autour, et l'autre face s'il y en a une. */
function SummaryTile({
  item,
  index,
  tapReady,
  onOpen,
}: {
  item: RevealCard;
  index: number;
  /** Faux juste après l'arrivée du résumé : un appui sur la carte ne compte pas encore. */
  tapReady: boolean;
  onOpen: (() => void) | undefined;
}) {
  const [side, setSide] = useState(0);
  const sides = cardSides(item.card).length;
  const name = item.card ? displayName(item.card) : 'Carte inconnue';
  const label = rarityLabel(item.card?.rarity, item.rarity);
  return (
    <li
      className="resume__carte"
      data-palier={item.rarity.tier}
      style={{ '--i': index } as CSSProperties}
    >
      <span className="resume__cadre">
        <RarityFrame rarity={item.rarity} small />
        <button
          type="button"
          className="resume__image"
          aria-label={`${name}, ${label}`}
          disabled={!onOpen}
          onClick={() => {
            if (tapReady) onOpen?.();
          }}
        >
          <span key={side} className="carte3d__face">
            <CardFace item={item} side={side} />
          </span>
        </button>
      </span>
      {sides > 1 && (
        <button
          type="button"
          className="button-secondary resume__autre-face"
          aria-label={`Voir l’autre face de ${name} (face ${String(side + 1)} sur ${String(sides)})`}
          onClick={() => {
            if (tapReady) setSide((side + 1) % sides);
          }}
        >
          <span aria-hidden="true">↻</span>
        </button>
      )}
    </li>
  );
}
