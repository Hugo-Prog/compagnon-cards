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

/** Vrai sur ordinateur. Sans `matchMedia` (navigateur très ancien) : le téléphone. */
function isWide(): boolean {
  return typeof matchMedia === 'function' && matchMedia(WIDE_SCREEN).matches;
}

/** Le cran de départ de cet écran. */
export function defaultZoom(): number {
  return isWide() ? DEFAULT_ZOOM_WIDE : DEFAULT_ZOOM;
}

/** Le plus grand cran de cet écran. */
export function maxZoom(): number {
  return isWide() ? MAX_ZOOM : MAX_ZOOM_NARROW;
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

/** Le dernier cran de cet écran (6 sur ordinateur, 4 sur téléphone), suivi en direct. */
export function useMaxZoom(): number {
  return useSyncExternalStore(subscribe, maxZoom);
}
