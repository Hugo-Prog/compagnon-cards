import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { collectorLabel, frontImages, gameName, type Card } from '../../domain/cards/card';
import { cardTitle, isArtCard } from '../../domain/cards/card-faces';
import { evaluateCard, ROLE_LABELS } from '../../domain/recommendation/card-evaluation';
import { KeywordList } from './KeywordList';
import { ManaCost } from './ManaSymbols';
import { useCardSwipe } from './swipe';
import { cardPath } from '../app/paths';
import { ART_CARD_TYPE } from '../labels';

/**
 * État de navigation posé par les liens de la fiche vers la fiche complète : la page de la
 * carte propose alors « Retour », qui revient à l'écran d'où l'on vient, fiche rouverte.
 */
export const FROM_SHEET = { fromSheet: true } as const;

/** Vrai si la page a été ouverte depuis la fiche d'un écran (deck, lot, collection). */
export function isFromSheet(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'fromSheet' in state;
}

const score = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** Note sur 5 en étoiles (demi-étoiles comprises), lue en clair par les lecteurs d'écran. */
export function Stars({ value }: { value: number }) {
  const label = `Note : ${score.format(value)} sur 5`;
  return (
    <span className="stars" role="img" aria-label={label} title={label}>
      <span className="stars__empty" aria-hidden="true">
        ★★★★★
      </span>
      <span
        className="stars__full"
        aria-hidden="true"
        style={{ width: `${String((Math.max(0, Math.min(5, value)) / 5) * 100)}%` }}
      >
        ★★★★★
      </span>
    </span>
  );
}

/** Carte voisine dans la liste de l'écran (deck, lot), pour passer d'une fiche à l'autre. */
export interface SheetNeighbour {
  card: Card;
  open: () => void;
}

/**
 * Fiche d'une carte, ouverte en bas de l'écran (au centre sur grand écran) : grande image, note,
 * rôles et raisons calculés par l'appli, capacités expliquées, puis les actions propres à
 * l'écran (quantité, échange…). Échap, le fond ou « Fermer » la referment ; le focus revient
 * alors à la tuile touchée. Avec des voisines, on passe à la carte précédente ou suivante par
 * un balayage, les flèches du clavier ou les boutons.
 */
export function CardSheet({
  card,
  reasons,
  onClose,
  previous,
  next,
  position,
  children,
}: {
  card: Card;
  /** Raisons à afficher à la place de celles de l'évaluation (celles du deck, par exemple). */
  reasons?: readonly string[];
  onClose: () => void;
  previous?: SheetNeighbour | undefined;
  next?: SheetNeighbour | undefined;
  /** Place de la carte dans la liste, par exemple « 3 / 21 ». */
  position?: string | undefined;
  children?: ReactNode;
}) {
  const titleId = useId();
  // Extension de l'écran : une carte bonus y garde son code (« MAR 12 »).
  const setCode = (useParams().code ?? card.set).toLowerCase();
  const evaluation = useMemo(() => evaluateCard(card), [card]);
  const images = frontImages(card);
  // Le nom d'une carte d'art une seule fois (et non « Nom // Nom »), comme dans sa fiche complète.
  const name = cardTitle(card);
  const shown = reasons ?? evaluation.reasons;

  const panel = useRef<HTMLElement>(null);
  const swipe = useCardSwipe((direction) => {
    (direction === 'next' ? next : previous)?.open();
  });
  // Nouvelle carte dans la même fiche : on repart du haut.
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [card.id]);

  // Fenêtre modale : le focus va au panneau (sans le faire défiler, pour garder le nom de la
  // carte en vue), Tab tourne à l'intérieur, la page dessous ne défile plus, Échap referme.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Marqué comme traité, pour un écran dessous qui écoute aussi Échap (menu de la partie).
        event.preventDefault();
        onClose();
      }
      if (event.key === 'Tab' && panel.current) trapTab(event, panel.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [onClose]);

  return (
    <div className="sheet">
      <button
        type="button"
        className="sheet__backdrop voile-plein"
        aria-label="Fermer la fiche"
        tabIndex={-1}
        onClick={onClose}
      />
      <section
        ref={panel}
        className="sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onTouchStart={swipe.onTouchStart}
        onTouchEnd={swipe.onTouchEnd}
      >
        <span className="sheet__handle" aria-hidden="true" />
        {(previous ?? next) && (
          <nav className="sheet__nav" aria-label="Cartes voisines">
            <button
              type="button"
              className="button-secondary"
              disabled={!previous}
              aria-label={previous ? `Carte précédente : ${cardTitle(previous.card)}` : undefined}
              onClick={previous?.open}
            >
              ← Précédente
            </button>
            {position && <span className="sheet__position">{position}</span>}
            <button
              type="button"
              className="button-secondary"
              disabled={!next}
              aria-label={next ? `Carte suivante : ${cardTitle(next.card)}` : undefined}
              onClick={next?.open}
            >
              Suivante →
            </button>
          </nav>
        )}
        <div className="sheet__head">
          {/* La clé rejoue l'apparition de l'image à chaque nouvelle carte. */}
          {/* Toucher la petite carte ouvre sa fiche complète, comme le bouton du bas. */}
          {images ? (
            <Link
              to={cardPath(card, setCode)}
              state={FROM_SHEET}
              className="sheet__image-link"
              aria-label={`Fiche complète : ${name}`}
            >
              <img
                key={card.id}
                className="sheet__image"
                src={images.normal}
                alt=""
                width={488}
                height={680}
              />
            </Link>
          ) : null}
          <div className="sheet__summary">
            <h2 id={titleId} className="sheet__title">
              {name}
            </h2>
            {gameName(card) !== undefined && (
              <p className="sheet__meta">Nom de jeu : {gameName(card)}</p>
            )}
            <p className="sheet__meta">
              <ManaCost cost={card.manaCost ?? card.faces?.[0]?.manaCost} />
            </p>
            <p className="sheet__meta">
              {isArtCard(card) ? ART_CARD_TYPE : card.typeLine} · n° {collectorLabel(card, setCode)}
            </p>
            {evaluation.kind !== 'land' && <Stars value={evaluation.score} />}
            {evaluation.roles.length > 0 && (
              <ul className="sheet__roles">
                {evaluation.roles.map((r) => (
                  <li key={r}>{ROLE_LABELS[r]}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {shown.length > 0 && (
          <ul className="sheet__reasons">
            {shown.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        <p className="sheet__hint">Note et raisons calculées par l'appli, à titre indicatif.</p>
        {/* Capacités de la carte : un toucher affiche leur explication. */}
        <KeywordList key={card.id} keywords={card.keywords} />
        {children}
        <div className="sheet__footer">
          <Link
            to={cardPath(card, setCode)}
            state={FROM_SHEET}
            className="button-like button-secondary"
          >
            Fiche complète
          </Link>
          <button type="button" onClick={onClose}>
            Fermer
          </button>
        </div>
      </section>
    </div>
  );
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex="0"]';

/**
 * Garde le focus dans le panneau : Tab après le dernier élément revient au premier, Maj+Tab
 * avant le premier va au dernier. Si le focus est sorti du panneau (bouton disparu), il y revient.
 */
export function trapTab(event: KeyboardEvent, container: HTMLElement): void {
  const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  const active = document.activeElement;
  const outside = !(active instanceof Node) || !container.contains(active) || active === container;
  if (event.shiftKey && (outside || active === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (outside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}
