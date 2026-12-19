import { useSyncExternalStore } from 'react';
import type { AmbianceId } from '../../domain/sets/ambiance';

/**
 * Apparence de l'appli, choisie dans les Réglages et gardée sur l'appareil :
 * - le mode : « sombre » (par défaut) ou « clair » ;
 * - l'ambiance : « classique » (Nuit arcane en sombre, Parchemin en clair), « extension »
 *   (l'ambiance de l'extension ouverte, s'il y en a une) ou une ambiance d'extension partout ;
 * - les animations : « completes » ou « reduites ».
 * Les animations sont aussi réduites quand le système le demande
 * (`prefers-reduced-motion`), quel que soit ce réglage.
 * C'est une simple préférence d'affichage : elle vit dans `localStorage`, pas dans la base.
 */
export type Mode = 'sombre' | 'clair';
export type AmbianceChoice = 'classique' | 'extension' | AmbianceId;
export type Motion = 'completes' | 'reduites';

export interface Appearance {
  mode: Mode;
  ambiance: AmbianceChoice;
  motion: Motion;
}

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'sombre',
  ambiance: 'extension',
  motion: 'completes',
};

const STORAGE_KEY = 'compagnon-cards.apparence';
const AMBIANCE_IDS: readonly AmbianceId[] = ['toile', 'cosmos'];

/** Couleur de la barre du navigateur sur téléphone, accordée à l'ambiance et au mode. */
const THEME_COLORS: Record<'classique' | AmbianceId, Record<Mode, string>> = {
  classique: { sombre: '#0b0e1a', clair: '#1f2a44' },
  toile: { sombre: '#0d0f1c', clair: '#13306b' },
  cosmos: { sombre: '#03050d', clair: '#0f2340' },
};

function parseAmbiance(value: unknown): AmbianceChoice {
  if (value === 'classique' || value === 'extension') return value;
  return AMBIANCE_IDS.find((id) => id === value) ?? DEFAULT_APPEARANCE.ambiance;
}

/**
 * Lit une apparence enregistrée ; une valeur absente ou abîmée donne l'apparence par défaut.
 * Reprend aussi l'ancien réglage « theme » (nuit ou parchemin), devenu le mode.
 */
export function parseAppearance(raw: string | null): Appearance {
  if (raw === null) return DEFAULT_APPEARANCE;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const clair =
      value.mode === 'clair' || (value.mode === undefined && value.theme === 'parchemin');
    return {
      mode: clair ? 'clair' : 'sombre',
      ambiance: parseAmbiance(value.ambiance),
      motion: value.motion === 'reduites' ? 'reduites' : 'completes',
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Navigation privée stricte : pas de stockage, on garde l'apparence par défaut.
    return null;
  }
}

let current: Appearance = parseAppearance(storage()?.getItem(STORAGE_KEY) ?? null);
/** Ambiance de l'extension ouverte à l'écran, posée par la mise en page. */
let openExtension: AmbianceId | undefined;
const listeners = new Set<() => void>();

/** L'ambiance affichée : celle du réglage, ou celle de l'extension ouverte. */
export function effectiveAmbiance(
  appearance: Appearance = current,
  extension: AmbianceId | undefined = openExtension,
): 'classique' | AmbianceId {
  if (appearance.ambiance === 'classique') return 'classique';
  if (appearance.ambiance === 'extension') return extension ?? 'classique';
  return appearance.ambiance;
}

/** Pose l'apparence sur la page : `data-mode`, `data-ambiance` et `data-motion` sur `<html>`. */
export function applyAppearance(appearance: Appearance = current): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const ambiance = effectiveAmbiance(appearance);
  root.dataset.mode = appearance.mode;
  root.dataset.ambiance = ambiance;
  root.dataset.motion = appearance.motion;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[ambiance][appearance.mode]);
}

/** L'extension ouverte change (ou on la quitte) : son ambiance s'applique si le réglage le veut. */
export function setOpenExtensionAmbiance(ambiance: AmbianceId | undefined): void {
  if (ambiance === openExtension) return;
  openExtension = ambiance;
  applyAppearance();
}

/** Change l'apparence, l'enregistre et prévient les écrans qui l'affichent. */
export function setAppearance(patch: Partial<Appearance>): void {
  current = { ...current, ...patch };
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Quota plein ou stockage refusé : le changement vaut pour cette visite.
  }
  applyAppearance(current);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** L'apparence en cours, pour les Réglages. */
export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, () => current);
}

/** Vrai si les animations doivent jouer : réglage de l'appli et préférence du système. */
export function motionAllowed(): boolean {
  if (current.motion === 'reduites') return false;
  return !(
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
