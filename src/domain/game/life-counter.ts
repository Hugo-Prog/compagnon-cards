/**
 * Compteur de points de vie d'une partie réelle, en fonctions pures : points de vie et
 * marqueurs poison de chaque joueur, historique des changements, pile ou face et dé.
 * Pensé pour deux joueurs (le duel du limité), mais la liste de joueurs en accepte plus.
 */
import type { Random } from '../recommendation/random';

export const STARTING_LIFE = 20;
/** Un joueur qui a dix marqueurs poison perd la partie. */
export const POISON_TO_LOSE = 10;

export type Counter = 'life' | 'poison';

export interface PlayerCount {
  life: number;
  poison: number;
}

/** Un changement : « joueur 1, −3 points de vie ». Les touchers successifs s'additionnent. */
export interface CounterChange {
  player: number;
  counter: Counter;
  delta: number;
}

export interface LifeGame {
  players: PlayerCount[];
  /** Du plus ancien au plus récent. */
  history: CounterChange[];
}

export function newGame(playerCount = 2, startingLife = STARTING_LIFE): LifeGame {
  return {
    players: Array.from({ length: playerCount }, () => ({ life: startingLife, poison: 0 })),
    history: [],
  };
}

/**
 * Ajoute `delta` au compteur d'un joueur. Le poison ne descend pas sous zéro ; les points de vie
 * si (un joueur peut être à −2). Deux changements de suite du même joueur et du même compteur
 * n'en font qu'un dans l'historique (−1, −1, −1 donne −3).
 */
export function change(game: LifeGame, player: number, counter: Counter, delta: number): LifeGame {
  const current = game.players[player];
  if (!current || delta === 0) return game;
  const next = Math.max(counter === 'poison' ? 0 : -Infinity, current[counter] + delta);
  const applied = next - current[counter];
  if (applied === 0) return game;
  const players = game.players.map((p, i) => (i === player ? { ...p, [counter]: next } : p));
  const last = game.history[game.history.length - 1];
  const history =
    last?.player === player && last.counter === counter
      ? [...game.history.slice(0, -1), { ...last, delta: last.delta + applied }]
      : [...game.history, { player, counter, delta: applied }];
  return { players, history: history.filter((h) => h.delta !== 0) };
}

/** Annule le dernier changement de l'historique. */
export function undo(game: LifeGame): LifeGame {
  const last = game.history[game.history.length - 1];
  if (!last) return game;
  const players = game.players.map((p, i) =>
    i === last.player ? { ...p, [last.counter]: p[last.counter] - last.delta } : p,
  );
  return { players, history: game.history.slice(0, -1) };
}

/** Vrai si le joueur a perdu : plus de points de vie, ou dix marqueurs poison. */
export function hasLost(count: PlayerCount): boolean {
  return count.life <= 0 || count.poison >= POISON_TO_LOSE;
}

/** « −3 », « +2 ». */
export function formatDelta(delta: number): string {
  return `${delta > 0 ? '+' : '−'}${String(Math.abs(delta))}`;
}

export type CoinSide = 'pile' | 'face';

export function flipCoin(random: Random): CoinSide {
  return random() < 0.5 ? 'pile' : 'face';
}

/** Un dé à `sides` faces : de 1 à `sides`. */
export function rollDie(random: Random, sides = 6): number {
  return 1 + Math.min(sides - 1, Math.floor(random() * sides));
}
