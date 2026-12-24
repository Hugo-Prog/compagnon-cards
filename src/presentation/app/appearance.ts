import { useSyncExternalStore } from 'react';

/**
 * Apparence de l'appli, choisie dans les Réglages et gardée sur l'appareil :
 * - le mode : « sombre » (par défaut) ou « clair » ;
 * - l'ambiance : « extension » (le style de l'extension ouverte, s'il y en a un ; classique
 *   ailleurs), « classique » (Nuit arcane en sombre, Parchemin en clair, partout) ou « fiche »
 *   (le style d'une extension choisie, partout : `fiche` le nomme, « fin/clair ») ;
 * - les animations : « completes » ou « reduites » ;
 * - la forme des blocs de l'écran Extensions : « tuiles » (par défaut) ou « bandeaux ».
 * Les animations sont aussi réduites quand le système le demande
 * (`prefers-reduced-motion`), quel que soit ce réglage.
 * C'est une simple préférence d'affichage : elle vit dans `localStorage`, pas dans la base.
 */
export type Mode = 'sombre' | 'clair';
export type AmbianceChoice = 'classique' | 'extension' | 'fiche';
export type Motion = 'completes' | 'reduites';
export type SetsDisplay = 'tuiles' | 'bandeaux';

export interface Appearance {
  mode: Mode;
  ambiance: AmbianceChoice;
  /** Le style choisi pour l'ambiance « fiche » : « extension/style » (« fin/clair »). */
  fiche: string | null;
  motion: Motion;
  /** Comment l'écran Extensions montre chaque extension. */
  setsDisplay: SetsDisplay;
}

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'sombre',
  ambiance: 'extension',
  fiche: null,
  motion: 'completes',
  setsDisplay: 'tuiles',
};

const STORAGE_KEY = 'compagnon-cards.apparence';
const FICHE = /^[a-z0-9]{2,8}\/[a-z0-9-]{1,30}$/;
/** Les anciennes ambiances dessinées, remplacées par les styles de leurs extensions. */
const LEGACY_AMBIANCES: Readonly<Record<string, string>> = {
  toile: 'spm/comics',
  cosmos: 'trk/espace',
};

/** Couleur de la barre du navigateur sur téléphone, accordée au mode (un style la remplace). */
const THEME_COLORS: Record<Mode, string> = { sombre: '#0b0e1a', clair: '#1f2a44' };

function parseAmbiance(value: unknown, fiche: unknown): Pick<Appearance, 'ambiance' | 'fiche'> {
  if (typeof value === 'string' && value in LEGACY_AMBIANCES) {
    return { ambiance: 'fiche', fiche: LEGACY_AMBIANCES[value] ?? null };
  }
  if (value === 'fiche' && typeof fiche === 'string' && FICHE.test(fiche)) {
    return { ambiance: 'fiche', fiche };
  }
  if (value === 'classique') return { ambiance: 'classique', fiche: null };
  return { ambiance: DEFAULT_APPEARANCE.ambiance, fiche: null };
}

/**
 * Lit une apparence enregistrée ; une valeur absente ou abîmée donne l'apparence par défaut.
 * Reprend aussi l'ancien réglage « theme » (nuit ou parchemin), devenu le mode. Une apparence
 * gardée avant le choix « Afficher les extensions » n'a pas ce champ : elle prend les tuiles.
 */
export function parseAppearance(raw: string | null): Appearance {
  if (raw === null) return DEFAULT_APPEARANCE;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const clair =
      value.mode === 'clair' || (value.mode === undefined && value.theme === 'parchemin');
    return {
      mode: clair ? 'clair' : 'sombre',
      ...parseAmbiance(value.ambiance, value.fiche),
      motion: value.motion === 'reduites' ? 'reduites' : 'completes',
      setsDisplay: value.setsDisplay === 'bandeaux' ? 'bandeaux' : 'tuiles',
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

/** Ce que l'appareil garde ; `null` si rien n'y est écrit, ou s'il refuse de le dire. */
function readStored(): string | null {
  try {
    return storage()?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

let current: Appearance = parseAppearance(readStored());
/** Faux quand la dernière écriture a été refusée : l'appareil garde alors un choix dépassé. */
let stored = true;
/**
 * Le mode imposé par le style affiché, s'il a son propre ton (Final Fantasy « Logo blanc » est
 * clair) : il passe avant le réglage, comme dans l'écran de son extension.
 */
let forcedMode: Mode | undefined;
const listeners = new Set<() => void>();

/** Pose l'apparence sur la page : `data-mode`, `data-ambiance` et `data-motion` sur `<html>`. */
export function applyAppearance(appearance: Appearance = current): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const mode = forcedMode ?? appearance.mode;
  root.dataset.mode = mode;
  root.dataset.ambiance = 'classique';
  root.dataset.motion = appearance.motion;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[mode]);
}

/** Le style affiché impose son ton (ou le rend, `undefined`). */
export function setForcedMode(mode: Mode | undefined): void {
  if (mode === forcedMode) return;
  forcedMode = mode;
  applyAppearance();
  for (const listener of listeners) listener();
}

/**
 * Reprend ce que l'appareil garde : un autre onglet du navigateur a pu y changer un réglage. Le
 * dernier style choisi reste en mémoire, même quand une autre ambiance est en service.
 */
function takeStored(): void {
  const raw = readStored();
  if (raw === null || !stored) return;
  const kept = parseAppearance(raw);
  current = { ...kept, fiche: kept.fiche ?? current.fiche };
}

/** Change l'apparence, l'enregistre et prévient les écrans qui l'affichent. */
export function setAppearance(patch: Partial<Appearance>): void {
  takeStored();
  current = { ...current, ...patch };
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(current));
    stored = true;
  } catch {
    // Quota plein ou stockage refusé : le changement vaut pour cette visite.
    stored = false;
  }
  applyAppearance(current);
  for (const listener of listeners) listener();
}

/* Un réglage changé dans un autre onglet du navigateur s'applique aussi à celui-ci. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY || event.newValue === null) return;
    takeStored();
    applyAppearance(current);
    for (const listener of listeners) listener();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** L'apparence en cours, pour les Réglages. */
export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, () => current);
}

/** Le mode imposé par le style affiché, s'il y en a un (les Réglages grisent alors le mode). */
export function useForcedMode(): Mode | undefined {
  return useSyncExternalStore(subscribe, () => forcedMode);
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

/** La préférence du système, suivie : elle peut changer pendant que l'écran est ouvert. */
function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : undefined;
}

function subscribeMotion(listener: () => void): () => void {
  const query = reducedMotionQuery();
  query?.addEventListener('change', listener);
  const stop = subscribe(listener);
  return () => {
    query?.removeEventListener('change', listener);
    stop();
  };
}

/** Comme `motionAllowed`, pour un composant : il se redessine quand l'un ou l'autre change. */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(subscribeMotion, motionAllowed);
}
