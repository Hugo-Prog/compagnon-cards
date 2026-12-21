import type { Color } from '../../domain/cards/card';
import { newGame, type LifeGame } from '../../domain/game/life-counter';
import { isBackdropKey, type BackdropPoolKind } from '../../domain/game/card-backdrop';
import { AMBIANCES, type AmbianceId } from '../../domain/sets/ambiance';

/**
 * La partie en cours et la personnalisation des côtés, gardées sur l'appareil : recharger la
 * page ou passer à une autre appli ne fait pas perdre le compte. Ce n'est pas une donnée de la
 * collection : elle vit dans `localStorage`, comme l'apparence.
 */
export interface Side {
  name: string;
  color: Color;
  /** Code de l'extension du deck de ce joueur (« blb »), ou null : la couleur seule. */
  set: string | null;
  /** L'ambiance de cette extension, s'il y en a une (son dessin, ou ton image, en fond). */
  ambiance: AmbianceId | null;
  /** Graine du tirage de la carte qui orne sa moitié (entre 0 et 1), renouvelée à chaque partie. */
  seed: number;
  /**
   * La carte de son fond (clé « extension/numéro »), une fois retenue : choisie dans la galerie,
   * ou tirée puis gardée. Null tant qu'aucune n'est retenue : la graine décide.
   */
  card: string | null;
  /** Vrai si cette carte a été choisie dans la galerie : elle reste d'une partie à l'autre. */
  chosen: boolean;
  /** Où le hasard tire sa carte : ses favorites (par défaut), les marquantes ou toutes. */
  source: BackdropPoolKind;
}

export interface SavedGame {
  game: LifeGame;
  sides: Side[];
  showPoison: boolean;
  /** Manches gagnées par chaque côté, pour un match en deux manches gagnantes. */
  wins: number[];
}

const KEY = 'compagnon-cards.partie';
const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

/** Le joueur qui tient le téléphone en bas, l'adversaire en haut (écran retourné). */
export const DEFAULT_SIDES: Side[] = [
  {
    name: 'Moi',
    color: 'R',
    set: null,
    ambiance: null,
    seed: 0,
    card: null,
    chosen: false,
    source: 'favorites',
  },
  {
    name: 'Adversaire',
    color: 'U',
    set: null,
    ambiance: null,
    seed: 0,
    card: null,
    chosen: false,
    source: 'favorites',
  },
];

export function defaultGame(): SavedGame {
  return { game: newGame(), sides: DEFAULT_SIDES, showPoison: false, wins: [0, 0] };
}

const isCount = (v: unknown): v is { life: number; poison: number } =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as { life?: unknown }).life === 'number' &&
  typeof (v as { poison?: unknown }).poison === 'number';

/** Relit une partie enregistrée ; une valeur absente ou abîmée donne une nouvelle partie. */
export function parseSavedGame(raw: string | null): SavedGame {
  if (raw === null) return defaultGame();
  try {
    const value = JSON.parse(raw) as Partial<SavedGame>;
    const players = value.game?.players;
    if (!Array.isArray(players) || players.length !== 2 || !players.every(isCount)) {
      return defaultGame();
    }
    const history = Array.isArray(value.game?.history) ? value.game.history : [];
    const sides = DEFAULT_SIDES.map((fallback, i) => {
      const side = value.sides?.[i];
      return {
        name: typeof side?.name === 'string' && side.name.trim() !== '' ? side.name : fallback.name,
        color: side && COLORS.includes(side.color) ? side.color : fallback.color,
        set: typeof side?.set === 'string' && /^[a-z0-9]{2,8}$/.test(side.set) ? side.set : null,
        ambiance: AMBIANCES.find((a) => a.id === side?.ambiance)?.id ?? null,
        seed: typeof side?.seed === 'number' && side.seed >= 0 && side.seed < 1 ? side.seed : 0,
        // Un ancien identifiant de carte (pas une clé « extension/numéro ») est oublié.
        card: typeof side?.card === 'string' && isBackdropKey(side.card) ? side.card : null,
        chosen: side?.chosen === true && typeof side.card === 'string' && isBackdropKey(side.card),
        source: side?.source === 'emblematic' || side?.source === 'all' ? side.source : 'favorites',
      } satisfies Side;
    });
    const wins = DEFAULT_SIDES.map((_, i) => {
      const w = value.wins?.[i];
      return typeof w === 'number' && Number.isInteger(w) && w >= 0 ? w : 0;
    });
    return {
      game: { players, history },
      sides,
      showPoison: value.showPoison === true,
      wins,
    };
  } catch {
    return defaultGame();
  }
}

export function loadSavedGame(): SavedGame {
  try {
    return parseSavedGame(localStorage.getItem(KEY));
  } catch {
    return defaultGame();
  }
}

export function storeSavedGame(saved: SavedGame): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Stockage plein ou refusé : la partie continue, sans être gardée.
  }
}
