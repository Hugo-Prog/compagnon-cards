import { describe, expect, it } from 'vitest';
import {
  change,
  flipCoin,
  formatDelta,
  hasLost,
  lifeSteps,
  newGame,
  rollDie,
  undo,
  winnerOf,
} from './life-counter';

describe('compteur de points de vie', () => {
  it('commence à 20 points de vie, sans poison, pour deux joueurs', () => {
    expect(newGame()).toEqual({
      players: [
        { life: 20, poison: 0 },
        { life: 20, poison: 0 },
      ],
      history: [],
    });
    expect(newGame(4, 40).players).toHaveLength(4);
  });

  it('additionne les touchers successifs dans l’historique', () => {
    let partie = newGame();
    partie = change(partie, 0, 'life', -1);
    partie = change(partie, 0, 'life', -1);
    partie = change(partie, 0, 'life', -1);
    partie = change(partie, 1, 'life', 5);
    partie = change(partie, 0, 'life', 2);
    expect(partie.players.map((p) => p.life)).toEqual([19, 25]);
    expect(partie.history).toEqual([
      { player: 0, counter: 'life', delta: -3 },
      { player: 1, counter: 'life', delta: 5 },
      { player: 0, counter: 'life', delta: 2 },
    ]);
  });

  it('ne fait pas descendre le poison sous zéro, mais laisse les points de vie négatifs', () => {
    let partie = change(newGame(), 1, 'poison', -1);
    expect(partie.history).toEqual([]);
    partie = change(partie, 1, 'poison', 3);
    partie = change(partie, 1, 'poison', -5);
    expect(partie.players[1]?.poison).toBe(0);
    expect(partie.history).toEqual([]);
    partie = change(partie, 0, 'life', -22);
    expect(partie.players[0]?.life).toBe(-2);
    // Joueur inconnu ou changement nul : rien ne bouge.
    expect(change(partie, 5, 'life', -1)).toBe(partie);
    expect(change(partie, 0, 'life', 0)).toBe(partie);
  });

  it('annule le dernier changement', () => {
    let partie = change(newGame(), 0, 'life', -4);
    partie = change(partie, 1, 'poison', 2);
    partie = undo(partie);
    expect(partie.players[1]).toEqual({ life: 20, poison: 0 });
    partie = undo(partie);
    expect(partie).toEqual(newGame());
    expect(undo(partie)).toBe(partie);
  });

  it('dit quand un joueur a perdu', () => {
    expect(hasLost({ life: 0, poison: 0 })).toBe(true);
    expect(hasLost({ life: 5, poison: 10 })).toBe(true);
    expect(hasLost({ life: 1, poison: 9 })).toBe(false);
  });

  it('écrit les changements avec leur signe', () => {
    expect(formatDelta(-3)).toBe('−3');
    expect(formatDelta(2)).toBe('+2');
  });

  it('lance une pièce et un dé', () => {
    expect(flipCoin(() => 0.2)).toBe('pile');
    expect(flipCoin(() => 0.7)).toBe('face');
    expect(rollDie(() => 0)).toBe(1);
    expect(rollDie(() => 0.999999)).toBe(6);
    expect(rollDie(() => 0.5, 20)).toBe(11);
  });

  it('donne l’historique d’un joueur comme une feuille de score', () => {
    let partie = change(newGame(), 0, 'life', -3);
    partie = change(partie, 1, 'life', -1);
    partie = change(partie, 0, 'life', -2);
    partie = change(partie, 0, 'poison', 1);
    partie = change(partie, 0, 'life', 1);
    expect(lifeSteps(partie, 0)).toEqual([
      { before: 20, delta: -3 },
      { before: 17, delta: -2 },
      { before: 15, delta: 1 },
    ]);
    expect(lifeSteps(partie, 1)).toEqual([{ before: 20, delta: -1 }]);
    expect(lifeSteps(newGame(), 0)).toEqual([]);
  });

  it('désigne le gagnant de la manche quand un seul joueur reste debout', () => {
    expect(winnerOf(newGame())).toBeNull();
    const fin = change(newGame(), 0, 'life', -20);
    expect(winnerOf(fin)).toBe(1);
    expect(winnerOf(change(fin, 1, 'poison', 10))).toBeNull();
    expect(winnerOf(change(newGame(1), 0, 'life', -1))).toBeNull();
  });
});
