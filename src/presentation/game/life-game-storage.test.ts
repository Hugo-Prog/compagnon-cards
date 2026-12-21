import { afterEach, describe, expect, it } from 'vitest';
import { change, newGame } from '../../domain/game/life-counter';
import {
  DEFAULT_SIDES,
  defaultGame,
  loadSavedGame,
  parseSavedGame,
  storeSavedGame,
} from './life-game-storage';

afterEach(() => {
  localStorage.clear();
});

describe('partie gardée sur l’appareil', () => {
  it('commence une nouvelle partie sans rien d’enregistré, ou avec une valeur abîmée', () => {
    expect(parseSavedGame(null)).toEqual(defaultGame());
    expect(parseSavedGame('{pas du json')).toEqual(defaultGame());
    expect(parseSavedGame('{"game":{"players":[{"life":"vingt"}]}}')).toEqual(defaultGame());
  });

  it('relit une partie et la personnalisation des côtés, en corrigeant le reste', () => {
    const game = change(newGame(), 0, 'life', -3);
    const relue = parseSavedGame(
      JSON.stringify({
        game,
        sides: [
          {
            name: 'Hugo',
            color: 'G',
            set: 'stk',
            ambiance: 'cosmos',
            seed: 0.25,
            card: 'stk/12',
            chosen: true,
            source: 'all',
          },
          // Un ancien identifiant de carte, une carte « choisie » sans clé : oubliés.
          {
            name: '',
            color: 'violet',
            set: '../x',
            ambiance: 'inconnue',
            seed: 7,
            card: 'id-abc',
            chosen: true,
          },
        ],
        showPoison: true,
        wins: [1, -2],
      }),
    );
    expect(relue.game).toEqual(game);
    expect(relue.sides).toEqual([
      {
        name: 'Hugo',
        color: 'G',
        set: 'stk',
        ambiance: 'cosmos',
        seed: 0.25,
        card: 'stk/12',
        chosen: true,
        source: 'all',
      },
      // Code d'extension impossible, graine hors bornes : on repart de zéro.
      DEFAULT_SIDES[1],
    ]);
    expect(relue.showPoison).toBe(true);
    // Une manche gagnée se relit ; une valeur impossible repart de zéro.
    expect(relue.wins).toEqual([1, 0]);
  });

  it('enregistre puis recharge la partie', () => {
    const saved = { ...defaultGame(), game: change(newGame(), 1, 'poison', 2) };
    storeSavedGame(saved);
    expect(loadSavedGame()).toEqual(saved);
  });
});
