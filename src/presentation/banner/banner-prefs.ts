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
  /** Comment montrer « Mon image » : son format (bandeau ou tout l'écran) et son cadrage. */
  image: ImageFrame;
}

/** Le cadrage de « Mon image ». */
export interface ImageFrame {
  /** Dans le bandeau seulement (les cartes restent sur le fond uni), ou derrière toute la page. */
  format: 'bandeau' | 'ecran';
  /** Entière (le reste à la couleur de l'extension), ou remplissant la zone (rognée). */
  fit: 'entiere' | 'remplir';
  /**
   * Où l'image se cale dans sa zone, en pourcentage (0 : à gauche ou en haut, 100 : à droite
   * ou en bas) ; quand elle déborde, la partie de l'image gardée.
   */
  x: number;
  y: number;
  /** Agrandissement, de 1 à `MAX_IMAGE_ZOOM`. */
  zoom: number;
  /** Sort du cadre une marge de `TRIM_MARGIN` autour de l'image (les bords blancs d'une affiche). */
  trim: boolean;
  /** Le nom du fichier importé, rappelé dans la fenêtre de cadrage ; null : inconnu. */
  name: string | null;
}

export const MAX_IMAGE_ZOOM = 3;
/** La marge qu'on peut sortir du cadre, de chaque côté de l'image (4 %). */
export const TRIM_MARGIN = 0.04;
export const DEFAULT_IMAGE_FRAME: ImageFrame = {
  format: 'bandeau',
  fit: 'entiere',
  x: 100,
  y: 50,
  zoom: 1,
  trim: false,
  name: null,
};

const clamp = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/**
 * Le cadrage d'une image recadrée par l'ancienne fenêtre, à la taille du bandeau : elle le
 * couvrait (`object-fit: cover`), calée à 50 % en largeur et 30 % en hauteur. Relue ainsi, elle
 * garde l'aspect qu'elle avait, sans fondu sur ses bords.
 */
export const LEGACY_BANNER_FRAME: ImageFrame = {
  format: 'bandeau',
  fit: 'remplir',
  x: 50,
  y: 30,
  zoom: 1,
  trim: false,
  name: null,
};

/**
 * Relit un cadrage ; une valeur abîmée reprend celle par défaut. Les cadrages gardés avant le
 * rognage des bords et le nom du fichier n'ont pas ces champs : pas de rognage, nom inconnu. À
 * cette époque, le cadrage ne valait que pour « Tout l'écran » : dans le bandeau, l'image était
 * recadrée à sa taille et le couvrait. Un ancien réglage « bandeau » (ou sans cadrage du tout) se
 * relit donc comme tel, et non comme une image entière calée à droite.
 */
export function parseImageFrame(v: unknown): ImageFrame {
  if (v === undefined) return LEGACY_BANNER_FRAME;
  if (typeof v !== 'object' || v === null) return DEFAULT_IMAGE_FRAME;
  const f = v as Record<string, unknown>;
  const format = f.format === 'ecran' ? 'ecran' : 'bandeau';
  // Le champ « trim » est écrit avec chaque cadrage depuis la fenêtre « Cadrer mon image ».
  if (!('trim' in f) && format === 'bandeau') return LEGACY_BANNER_FRAME;
  return {
    format,
    fit: f.fit === 'remplir' ? 'remplir' : 'entiere',
    x: clamp(f.x, 0, 100, DEFAULT_IMAGE_FRAME.x),
    y: clamp(f.y, 0, 100, DEFAULT_IMAGE_FRAME.y),
    zoom: clamp(f.zoom, 1, MAX_IMAGE_ZOOM, 1),
    trim: f.trim === true,
    name: typeof f.name === 'string' && f.name.length > 0 ? f.name.slice(0, 120) : null,
  };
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
    // Par défaut, les cartes marquantes de l'extension (décision de Hugo, 21 décembre 2026) ;
    // les réglages déjà gardés ne changent pas.
    source: 'emblematic',
    display: 'one',
    seed,
    style: null,
    logo: null,
    speed: 'normale',
    card: null,
    image: DEFAULT_IMAGE_FRAME,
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
        image: parseImageFrame(p.image),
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
