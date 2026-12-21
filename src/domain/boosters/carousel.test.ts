import { describe, expect, it } from 'vitest';
import {
  boosterNumber,
  dragAngle,
  dragSteps,
  nextUnopened,
  ringRotation,
  shortestSteps,
  stepAngle,
  wrapIndex,
} from './carousel';

describe('carrousel des boosters', () => {
  it('répartit les boosters sur le cercle', () => {
    expect(stepAngle(6)).toBe(60);
    expect(stepAngle(4)).toBe(90);
    // Aucun booster : pas de division par zéro.
    expect(stepAngle(0)).toBe(360);
  });

  it('ramène une position quelconque au numéro du booster', () => {
    expect(wrapIndex(0, 6)).toBe(0);
    expect(wrapIndex(7, 6)).toBe(1);
    expect(wrapIndex(-1, 6)).toBe(5);
    expect(wrapIndex(-13, 6)).toBe(5);
    expect(wrapIndex(3, 0)).toBe(0);
  });

  it('tourne le cercle pour amener la position au milieu', () => {
    expect(ringRotation(0, 6)).toBe(-0);
    expect(ringRotation(2, 6)).toBe(-120);
    // Au-delà d'un tour, l'angle continue : pas de retour en arrière visible.
    expect(ringRotation(7, 6)).toBe(-420);
    expect(ringRotation(-1, 6)).toBe(60);
  });

  it('prend le plus court chemin d’un booster à un autre', () => {
    expect(shortestSteps(0, 1, 6)).toBe(1);
    expect(shortestSteps(0, 5, 6)).toBe(-1);
    expect(shortestSteps(5, 0, 6)).toBe(1);
    expect(shortestSteps(1, 4, 6)).toBe(3);
    expect(shortestSteps(4, 1, 6)).toBe(3);
    expect(shortestSteps(2, 2, 6)).toBe(0);
    expect(shortestSteps(0, 3, 0)).toBe(0);
  });

  it('compte les crans d’un glissement : vers la gauche, le booster suivant', () => {
    // Un cran = 60 % de la largeur du sachet (200 px → 120 px).
    expect(dragSteps(-120, 200)).toBe(1);
    expect(dragSteps(120, 200)).toBe(-1);
    expect(dragSteps(-250, 200)).toBe(2);
    // Un petit glissement ne tourne pas ; un peu plus qu'un tiers de cran tourne d'un cran.
    expect(dragSteps(-30, 200)).toBe(0);
    expect(dragSteps(-50, 200)).toBe(1);
    expect(dragSteps(50, 200)).toBe(-1);
    expect(dragSteps(-120, 0)).toBe(0);
  });

  it('fait suivre le doigt au cercle pendant le glissement', () => {
    expect(dragAngle(120, 200, 6)).toBe(60);
    expect(dragAngle(-60, 200, 6)).toBe(-30);
    expect(dragAngle(60, 0, 6)).toBe(0);
  });

  it('trouve le prochain booster fermé, en tournant vers l’avant', () => {
    expect(nextUnopened(0, new Set([0]), 6)).toBe(1);
    expect(nextUnopened(4, new Set([4, 5, 0]), 6)).toBe(1);
    // Le booster lui-même vient en dernier.
    expect(nextUnopened(2, new Set([0, 1, 3, 4, 5]), 6)).toBe(2);
    expect(nextUnopened(2, new Set([0, 1, 2, 3, 4, 5]), 6)).toBeUndefined();
  });

  it('numérote le booster qu’on s’apprête à ouvrir', () => {
    expect(boosterNumber(0, 6)).toBe(1);
    expect(boosterNumber(1, 6)).toBe(2);
    expect(boosterNumber(6, 6)).toBe(6);
    expect(boosterNumber(0, 0)).toBe(1);
  });
});
