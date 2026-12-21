import { isBackdropKey } from '../../domain/game/card-backdrop';
import { BANNER_SOURCES, type BannerSource, type DisplayMode } from '../../domain/sets/banner';

/*
 * Les réglages du bandeau de chaque extension, gardés sur l'appareil : d'où viennent ses
 * illustrations, la graine du tirage, le style de sa fiche et le logo choisi. Une simple
 * préférence d'affichage : elle vit dans `localStorage`, comme l'apparence.
 */

export interface BannerPrefs {
  source: BannerSource;
  /** Une illustration, ou toutes celles de la source qui défilent. */
  display: DisplayMode;
  /** Graine du tirage (entre 0 et 1) : « Une autre au hasard » la renouvelle. */
  seed: number;
  /** Style choisi dans la fiche de l'extension, ou null : le premier. */
  style: string | null;
  /** Logo importé montré à la place du titre, ou null : le titre écrit. */
  logo: string | null;
  /** Vitesse du défilement, quand les illustrations défilent. */
  speed: ScrollSpeed;
  /** La carte choisie dans la galerie pour la source « Une carte choisie » (« spm/14 »). */
  card: string | null;
}

export type ScrollSpeed = 'lente' | 'normale' | 'rapide';
export const SCROLL_SPEEDS: readonly ScrollSpeed[] = ['lente', 'normale', 'rapide'];
/** Secondes par illustration, selon la vitesse. */
export const SECONDS_PER_CARD: Record<ScrollSpeed, number> = { lente: 14, normale: 9, rapide: 5 };

export type AllBannerPrefs = Readonly<Record<string, BannerPrefs>>;

const KEY = 'compagnon-cards.bandeaux';
const SCHEMA_VERSION = 1;
const SET_CODE = /^[a-z0-9]{2,8}$/;

export function defaultBannerPrefs(seed: number): BannerPrefs {
  return {
    source: 'favorites',
    display: 'one',
    seed,
    style: null,
    logo: null,
    speed: 'normale',
    card: null,
  };
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** Relit les réglages gardés ; une valeur abîmée est ignorée, extension par extension. */
export function parseBannerPrefs(raw: string | null): AllBannerPrefs {
  if (raw === null) return {};
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; sets?: unknown };
    if (value.schemaVersion !== SCHEMA_VERSION || typeof value.sets !== 'object') return {};
    const prefs: Record<string, BannerPrefs> = {};
    for (const [code, v] of Object.entries(value.sets as Record<string, unknown>)) {
      if (!SET_CODE.test(code) || typeof v !== 'object' || v === null) continue;
      const p = v as Record<string, unknown>;
      // « Les plus représentatives » est devenu « Mes favorites » (une seule liste d'étoiles).
      const named = p.source === 'representatives' ? 'favorites' : p.source;
      const source = BANNER_SOURCES.find((s) => s === named);
      const seed = typeof p.seed === 'number' && p.seed >= 0 && p.seed < 1 ? p.seed : null;
      if (!source || seed === null) continue;
      prefs[code] = {
        source,
        // « lands » : l'ancien nom du réglage, quand seuls les terrains pouvaient défiler.
        display: (p.display ?? p.lands) === 'scroll' ? 'scroll' : 'one',
        seed,
        style: text(p.style),
        logo: text(p.logo),
        speed: SCROLL_SPEEDS.find((v) => v === p.speed) ?? 'normale',
        card: typeof p.card === 'string' && isBackdropKey(p.card) ? p.card : null,
      };
    }
    return prefs;
  } catch {
    return {};
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadBannerPrefs(): AllBannerPrefs {
  return parseBannerPrefs(storage()?.getItem(KEY) ?? null);
}

export function storeBannerPrefs(prefs: AllBannerPrefs): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, sets: prefs }));
  } catch {
    // Stockage plein ou refusé : le réglage vaut pour cette visite.
  }
}

/*
 * Les réglages des bandeaux sont aussi écrits par d'autres écrans que le bandeau (la galerie,
 * quand on y choisit la carte du bandeau) : ceux qui les affichent sont prévenus.
 */
const listeners = new Set<() => void>();

/** Suit les changements des réglages ; rend la fonction qui arrête de les suivre. */
export function subscribeBannerPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Change le réglage d'une extension (à partir de `fallback` s'il n'est pas encore gardé). */
export function updateBannerPrefs(
  code: string,
  patch: Partial<BannerPrefs>,
  fallback: BannerPrefs = defaultBannerPrefs(Math.random()),
): void {
  const all = loadBannerPrefs();
  storeBannerPrefs({ ...all, [code]: { ...(all[code] ?? fallback), ...patch } });
  for (const listener of listeners) listener();
}
