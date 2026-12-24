import { describe, expect, it } from 'vitest';
import {
  nearestQuarts,
  POSITION_LABELS,
  positionOf,
  restored,
  shownQuarts,
  turned,
  UNTURNED,
  type CardRotation,
} from './card-rotation';

/** Une suite d'appuis, depuis une carte qui arrive : `1` à droite, `-1` à gauche. */
const appuis = (pas: readonly (1 | -1)[], arrivee = 0): CardRotation =>
  pas.reduce((rotation, sens) => turned(rotation, arrivee, sens), UNTURNED);

describe('carte tournée dans sa fiche', () => {
  it('ramène un angle cumulé à l’une des quatre positions', () => {
    expect([0, 1, 2, 3, 4, 5, 8].map(positionOf)).toEqual([0, 1, 2, 3, 0, 1, 0]);
    expect([-1, -2, -3, -4, -5].map(positionOf)).toEqual([3, 2, 1, 0, 3]);
  });

  it('ajoute un quart de tour à chaque appui, dans le sens du bouton', () => {
    expect(UNTURNED).toEqual({ quarts: 0, chosen: false });
    expect(appuis([1])).toEqual({ quarts: 1, chosen: true });
    expect(appuis([1, 1])).toEqual({ quarts: 2, chosen: true });
    expect(appuis([1, 1, 1])).toEqual({ quarts: 3, chosen: true });
    expect(appuis([-1])).toEqual({ quarts: -1, chosen: true });
    expect(appuis([-1, -1, -1])).toEqual({ quarts: -3, chosen: true });
  });

  it('continue dans le même sens après trois quarts de tour, sans revenir en arrière', () => {
    // Quatre appuis à droite : un tour complet (4), pas un retour à 0 par trois quarts de tour.
    expect(appuis([1, 1, 1, 1])).toEqual({ quarts: 4, chosen: false });
    expect(appuis([1, 1, 1, 1, 1])).toEqual({ quarts: 5, chosen: true });
    expect(appuis([-1, -1, -1, -1])).toEqual({ quarts: -4, chosen: false });
    expect(appuis([-1, -1, -1, -1, -1])).toEqual({ quarts: -5, chosen: true });
  });

  it('ne tient plus la carte pour tournée quand elle revient à sa position d’arrivée', () => {
    expect(appuis([1, -1])).toEqual({ quarts: 0, chosen: false });
    expect(appuis([-1, 1])).toEqual({ quarts: 0, chosen: false });
    expect(appuis([1, 1, -1, -1])).toEqual({ quarts: 0, chosen: false });
  });

  it('rétablit par le chemin le plus court', () => {
    // Un quart de tour à droite ou à gauche : un quart de tour dans l'autre sens.
    expect(restored(appuis([1]), 0)).toEqual({ quarts: 0, chosen: false });
    expect(restored(appuis([-1]), 0)).toEqual({ quarts: 0, chosen: false });
    // Trois quarts de tour à droite : un quart de plus à droite, pas trois en arrière.
    expect(restored(appuis([1, 1, 1]), 0)).toEqual({ quarts: 4, chosen: false });
    expect(restored(appuis([-1, -1, -1]), 0)).toEqual({ quarts: -4, chosen: false });
    // À l'envers, les deux chemins se valent : celui qui défait des tours, pas celui qui en ajoute.
    expect(restored(appuis([1, 1]), 0)).toEqual({ quarts: 0, chosen: false });
    expect(restored(appuis([-1, -1]), 0)).toEqual({ quarts: 0, chosen: false });
    expect(restored(appuis([1, 1, 1, 1, 1, 1]), 0)).toEqual({ quarts: 4, chosen: false });
    // Déjà à sa position d'arrivée : rien ne bouge.
    expect(restored(UNTURNED, 0)).toEqual(UNTURNED);
    expect(restored(appuis([1, 1, 1, 1]), 0)).toEqual({ quarts: 4, chosen: false });
  });

  it('trouve l’angle le plus proche pour chaque position', () => {
    expect(nearestQuarts(0, 0)).toBe(0);
    expect(nearestQuarts(0, 1)).toBe(1);
    expect(nearestQuarts(0, -1)).toBe(-1);
    expect(nearestQuarts(0, 3)).toBe(-1);
    expect(nearestQuarts(3, 0)).toBe(4);
    expect(nearestQuarts(5, 0)).toBe(4);
    expect(nearestQuarts(-3, 0)).toBe(-4);
    expect(nearestQuarts(4, 1)).toBe(5);
    expect(nearestQuarts(4, -1)).toBe(3);
    expect(nearestQuarts(2, 0)).toBe(0);
    expect(nearestQuarts(-2, 0)).toBe(0);
    expect(nearestQuarts(0, 2)).toBe(2);
  });

  describe('position d’arrivée couchée', () => {
    it('montre la position d’arrivée tant que la carte n’a pas été tournée', () => {
      expect(shownQuarts(UNTURNED, 0)).toBe(0);
      expect(shownQuarts(UNTURNED, 1)).toBe(1);
      expect(shownQuarts(UNTURNED, -1)).toBe(-1);
    });

    it('garde le choix de l’utilisateur quand la position d’arrivée change', () => {
      const choisie = appuis([1, 1]);
      expect(shownQuarts(choisie, 0)).toBe(2);
      expect(shownQuarts(choisie, 1)).toBe(2);
      expect(shownQuarts(choisie, -1)).toBe(2);
    });

    it('tourne depuis la position d’arrivée, et y revient', () => {
      // Arrivée couchée vers la droite : un appui à gauche la met droite, et c'est un choix.
      expect(appuis([-1], 1)).toEqual({ quarts: 0, chosen: true });
      expect(appuis([-1, 1], 1)).toEqual({ quarts: 1, chosen: false });
      expect(appuis([1], 1)).toEqual({ quarts: 2, chosen: true });
      expect(restored(appuis([-1], 1), 1)).toEqual({ quarts: 1, chosen: false });
      expect(restored(appuis([1, 1], 1), 1)).toEqual({ quarts: 1, chosen: false });
      expect(restored(appuis([1, 1, 1], 1), 1)).toEqual({ quarts: 5, chosen: false });
      // Arrivée couchée vers la gauche.
      expect(appuis([1], -1)).toEqual({ quarts: 0, chosen: true });
      expect(restored(appuis([1], -1), -1)).toEqual({ quarts: -1, chosen: false });
    });

    it('suit la position d’arrivée par le chemin le plus court après « Rétablir »', () => {
      // Rétablie après trois quarts de tour à droite : l'image est à un tour complet (4).
      const retablie = restored(appuis([1, 1, 1]), 0);
      expect(shownQuarts(retablie, 0)).toBe(4);
      // La position d'arrivée devient « couchée » : un quart de tour de plus, pas un retour à 1.
      expect(shownQuarts(retablie, 1)).toBe(5);
      expect(shownQuarts(retablie, -1)).toBe(3);
    });
  });

  it('nomme les quatre positions', () => {
    expect(POSITION_LABELS).toEqual({
      0: 'Carte droite',
      1: 'Carte couchée vers la droite',
      2: 'Carte à l’envers',
      3: 'Carte couchée vers la gauche',
    });
    expect(POSITION_LABELS[positionOf(-1)]).toBe('Carte couchée vers la gauche');
  });
});
