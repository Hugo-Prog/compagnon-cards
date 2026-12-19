import type { Color } from '../../domain/cards/card';
import { newGame, type LifeGame } from '../../domain/game/life-counter';

/**
 * La partie en cours et la personnalisation des côtés, gardées sur l'appareil : recharger la
 * page ou passer à une autre appli ne fait pas perdre le compte. Ce n'est pas une donnée de la
 * collection : elle vit dans `localStorage`, comme l'apparence.
 */
export interface Side {
  name: string;
  color: Color;
}

export interface SavedGame {
  game: LifeGame;
  sides: Side[];
  showPoison: boolean;
}

const KEY = 'compagnon-cards.partie';
const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

/** Le joueur qui tient le téléphone en bas, l'adversaire en haut (écran retourné). */
export const DEFAULT_SIDES: Side[] = [
  { name: 'Moi', color: 'R' },
  { name: 'Adversaire', color: 'U' },
];

export function defaultGame(): SavedGame {
  return { game: newGame(), sides: DEFAULT_SIDES, showPoison: false };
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
      };
    });
    return { game: { players, history }, sides, showPoison: value.showPoison === true };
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
