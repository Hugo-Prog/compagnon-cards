import { useSyncExternalStore } from 'react';

/**
 * Apparence de l'appli, choisie dans les Réglages et gardée sur l'appareil :
 * - le thème : « nuit » (arcane, sombre, par défaut) ou « parchemin » (clair) ;
 * - les animations : « completes » ou « reduites ».
 * Les animations sont aussi réduites quand le système le demande
 * (`prefers-reduced-motion`), quel que soit ce réglage.
 * C'est une simple préférence d'affichage : elle vit dans `localStorage`, pas dans la base.
 */
export type Theme = 'nuit' | 'parchemin';
export type Motion = 'completes' | 'reduites';

export interface Appearance {
  theme: Theme;
  motion: Motion;
}

export const DEFAULT_APPEARANCE: Appearance = { theme: 'nuit', motion: 'completes' };

const STORAGE_KEY = 'compagnon-cards.apparence';

/** Couleur de la barre du navigateur sur téléphone, accordée au thème. */
const THEME_COLORS: Record<Theme, string> = { nuit: '#0b0e1a', parchemin: '#1f2a44' };

/** Lit une apparence enregistrée ; une valeur absente ou abîmée donne l'apparence par défaut. */
export function parseAppearance(raw: string | null): Appearance {
  if (raw === null) return DEFAULT_APPEARANCE;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof Appearance, unknown>>;
    return {
      theme: value.theme === 'parchemin' ? 'parchemin' : 'nuit',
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
const listeners = new Set<() => void>();

/** Pose l'apparence sur la page : `data-theme` et `data-motion` sur `<html>`. */
export function applyAppearance(appearance: Appearance = current): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = appearance.theme;
  root.dataset.motion = appearance.motion;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[appearance.theme]);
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
