import { useSyncExternalStore } from 'react';
import { WIDE_SCREEN } from '../app/use-wide-screen';

/*
 * La taille des cartes de la galerie, comme le zoom d'une recherche d'images : plus grandes,
 * moins par ligne ; plus petites, davantage. Une préférence de l'appareil, gardée dans
 * `localStorage` (un grand écran n'a pas les mêmes besoins qu'un téléphone).
 *
 * Tant que rien n'a été choisi, le cran de départ dépend de l'écran, dès le premier affichage
 * (pas de saut) et sans rien écrire : seul un choix (−, + ou le curseur) est gardé.
 *
 * Sur ordinateur (à partir de 1024 px), deux crans de plus que sur téléphone : un cran 5 ou 6
 * gardé puis relu sur un écran étroit s'affiche comme le cran 4, sans être oublié.
 *
 * Un cran n'a de sens que s'il change le nombre de cartes par rangée : sur un écran de 1440 px,
 * les crans 5 et 6 rangent tous deux 2 cartes de la même taille. La galerie donne donc la
 * largeur de sa grille (`measureGallery`) : le curseur s'arrête au dernier cran qui change
 * quelque chose, et − / + sautent les crans qui ne changeraient rien.
 */

const KEY = 'compagnon-cards.taille-cartes';
/**
 * Crans du zoom sur ordinateur : 0 (les plus petites) à `MAX_ZOOM` (les plus grandes). Largeur
 * d'une carte, en rem : 6,5 / 8,75 / 11,5 / 15 / 19 / 24 / 30 (styles.css). Sur un écran de
 * 2560 px, les trois derniers donnent 7, 5 et 4 cartes par rangée.
 */
export const MAX_ZOOM = 6;
/** Le dernier cran sur téléphone : une carte par rangée, on ne peut pas faire plus grand. */
export const MAX_ZOOM_NARROW = 4;
/** Le cran de départ sur téléphone : trois cartes par ligne. */
export const DEFAULT_ZOOM = 1;
/**
 * Le cran de départ sur ordinateur (à partir de 1024 px) : des cartes de 19 rem, l'ancien
 * maximum, dont le texte se lit de loin sur un grand écran (décision de Hugo, 22 décembre 2026).
 */
export const DEFAULT_ZOOM_WIDE = 4;

/**
 * Largeur d'une carte à chaque cran, en rem, dans la grille des écrans de 768 px et plus
 * (`--taille-carte` de styles.css), et l'écart entre deux cartes.
 */
export const CARD_SIZES_REM = [6.5, 8.75, 11.5, 15, 19, 24, 30] as const;
const GRID_GAP_REM = 0.625;
/** À partir de 768 px, la grille range autant de cartes que la place le permet (styles.css). */
const FLOWING_GRID = '(min-width: 48rem)';

/**
 * Le nombre de cartes par rangée à ce cran, dans une grille de cette largeur (en pixels) : le
 * calcul de `repeat(auto-fill, minmax(taille, 1fr))`.
 */
export function galleryColumns(level: number, width: number, rem = 16): number {
  const size = (CARD_SIZES_REM[level] ?? CARD_SIZES_REM[MAX_ZOOM]) * rem;
  const gap = GRID_GAP_REM * rem;
  return Math.max(1, Math.floor((width + gap) / (size + gap)));
}

/** La grille mesurée : sa largeur et la taille du rem, en pixels. `null` : pas encore mesurée. */
let grid: { width: number; rem: number } | null = null;

/**
 * Le nombre de cartes par rangée de chaque cran dans la grille mesurée. `null` tant qu'elle ne
 * l'est pas, et sur téléphone (ses crans fixent le nombre de cartes) : chaque cran compte alors.
 */
function measuredColumns(): ((level: number) => number) | null {
  if (!grid || typeof matchMedia !== 'function' || !matchMedia(FLOWING_GRID).matches) return null;
  const { width, rem } = grid;
  return (level) => galleryColumns(level, width, rem);
}

/** Vrai sur ordinateur. Sans `matchMedia` (navigateur très ancien) : le téléphone. */
function isWide(): boolean {
  return typeof matchMedia === 'function' && matchMedia(WIDE_SCREEN).matches;
}

/** Le cran de départ de cet écran. */
export function defaultZoom(): number {
  return isWide() ? DEFAULT_ZOOM_WIDE : DEFAULT_ZOOM;
}

/**
 * Le plus grand cran de cet écran : 6 sur ordinateur, 4 sur téléphone, moins si les derniers
 * crans rangent les cartes de la même façon (le cran 6 ne change rien sous 1500 px environ).
 */
export function maxZoom(): number {
  let max = isWide() ? MAX_ZOOM : MAX_ZOOM_NARROW;
  const columns = measuredColumns();
  // Deux derniers crans qui rangent autant de cartes : le dernier ne change rien.
  while (columns && max > 0 && columns(max) === columns(max - 1)) max -= 1;
  return max;
}

/**
 * Le cran où mène « − » (`-1`) ou « + » (`1`) depuis celui-ci : le premier qui change le nombre
 * de cartes par rangée. `null` : il n'y en a pas, le bouton n'a rien à offrir.
 */
export function stepZoom(level: number, direction: 1 | -1): number | null {
  const max = maxZoom();
  const columns = measuredColumns();
  for (let next = level + direction; next >= 0 && next <= max; next += direction) {
    if (!columns || columns(next) !== columns(level)) return next;
  }
  return null;
}

/** Le cran gardé, s'il est valide ; sinon `null` : rien n'a été choisi. */
function parseChoice(raw: string | null): number | null {
  const n = Number(raw);
  return raw !== null && raw.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= MAX_ZOOM
    ? n
    : null;
}

/** Le cran affiché sur cet écran : le choix s'il y en a un, borné à ce que l'écran permet. */
function shown(choice: number | null): number {
  return Math.min(choice ?? defaultZoom(), maxZoom());
}

/** Le cran gardé s'il est valide, sinon le cran de départ ; borné aux crans de cet écran. */
export function parseZoom(raw: string | null): number {
  return shown(parseChoice(raw));
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function read(): number | null {
  return parseChoice(storage()?.getItem(KEY) ?? null);
}

/** Le cran choisi sur cet appareil ; `null` tant que rien n'a été choisi. */
let chosen = read();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** Change la taille des cartes, bornée aux crans de cet écran, et garde ce choix. */
export function setCardZoom(level: number): void {
  chosen = Math.min(maxZoom(), Math.max(0, Math.round(level)));
  try {
    storage()?.setItem(KEY, String(chosen));
  } catch {
    // Stockage plein : le réglage vaut pour cette visite.
  }
  notify();
}

/** Relit le réglage gardé (les tests vident `localStorage`). */
export function reloadCardZoom(): void {
  chosen = read();
  notify();
}

/** Donne la largeur de la grille de la galerie, en pixels ; `null` quand on la quitte. */
export function setGalleryWidth(width: number | null): void {
  const measured = width !== null && width > 0 ? width : null;
  if (measured === (grid?.width ?? null)) return;
  // Les crans sont en rem : la taille du texte choisie dans le navigateur compte.
  const rem =
    typeof getComputedStyle === 'function'
      ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      : Number.NaN;
  grid = measured === null ? null : { width: measured, rem: rem > 0 ? rem : 16 };
  notify();
}

/**
 * À poser en `ref` sur la galerie : sa largeur est mesurée dès l'affichage (avant que l'écran
 * soit peint, pas de saut), puis suivie quand la fenêtre change de taille.
 */
export function measureGallery(element: HTMLElement | null): (() => void) | undefined {
  if (!element) return undefined;
  setGalleryWidth(element.getBoundingClientRect().width);
  const observer =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
          const entry = entries.at(-1);
          if (entry) setGalleryWidth(entry.contentRect.width);
        })
      : null;
  observer?.observe(element);
  return () => {
    observer?.disconnect();
    setGalleryWidth(null);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Le cran de départ et le dernier cran suivent l'écran (fenêtre redimensionnée, tablette
  // tournée) ; le choix gardé, lui, ne change pas.
  const screen = typeof matchMedia === 'function' ? matchMedia(WIDE_SCREEN) : null;
  screen?.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    screen?.removeEventListener('change', listener);
  };
}

/** La taille des cartes sur cet écran ; l'écran suit ses changements. */
export function useCardZoom(): number {
  return useSyncExternalStore(subscribe, () => shown(chosen));
}

/** Le dernier cran de cet écran (6 au plus sur ordinateur, 4 sur téléphone), suivi en direct. */
export function useMaxZoom(): number {
  return useSyncExternalStore(subscribe, maxZoom);
}

/** Le cran où mène « − » ou « + » depuis le cran affiché ; `null` si le bouton n'offre rien. */
export function useZoomStep(direction: 1 | -1): number | null {
  return useSyncExternalStore(subscribe, () => stepZoom(shown(chosen), direction));
}
