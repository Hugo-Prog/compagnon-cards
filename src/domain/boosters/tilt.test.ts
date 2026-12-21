import { describe, expect, it } from 'vitest';
import {
  deviceTilt,
  FLAT_TILT,
  isStrongShake,
  MAX_DEVICE_TILT,
  MAX_POINTER_TILT,
  motionForce,
  pointerTilt,
  recentSamples,
  SHAKE_FORCE,
} from './tilt';

const rect = { left: 100, top: 50, width: 200, height: 300 };

describe('inclinaison vers le pointeur', () => {
  it('laisse le sachet droit avec le pointeur au milieu', () => {
    expect(pointerTilt({ x: 200, y: 200 }, rect)).toEqual(FLAT_TILT);
  });

  it('penche vers le coin où se trouve la souris', () => {
    // En haut à droite : le haut vient vers soi, le bord droit recule.
    expect(pointerTilt({ x: 300, y: 50 }, rect)).toEqual({
      rotateX: MAX_POINTER_TILT,
      rotateY: MAX_POINTER_TILT,
      glare: 100,
    });
    expect(pointerTilt({ x: 100, y: 350 }, rect)).toEqual({
      rotateX: -MAX_POINTER_TILT,
      rotateY: -MAX_POINTER_TILT,
      glare: 0,
    });
  });

  it('garde l’inclinaison du bord quand la souris sort du sachet', () => {
    expect(pointerTilt({ x: 900, y: 200 }, rect).rotateY).toBe(MAX_POINTER_TILT);
  });

  it('reste droit pour un sachet sans taille (pas encore affiché)', () => {
    expect(pointerTilt({ x: 10, y: 10 }, { left: 0, top: 0, width: 0, height: 0 })).toBe(FLAT_TILT);
  });
});

describe('inclinaison avec le téléphone', () => {
  it('suit l’inclinaison de gauche à droite, plafonnée', () => {
    expect(deviceTilt({ beta: 45, gamma: 15 }, 45)).toEqual({
      rotateX: 0,
      rotateY: MAX_DEVICE_TILT / 2,
      glare: 75,
    });
    expect(deviceTilt({ beta: 45, gamma: -80 }, 45).rotateY).toBe(-MAX_DEVICE_TILT);
  });

  it('ne compte que le mouvement depuis la position de repos', () => {
    expect(deviceTilt({ beta: 60, gamma: 0 }, 30).rotateX).toBe(-MAX_DEVICE_TILT / 2);
    expect(deviceTilt({ beta: 30, gamma: 0 }, 30).rotateX).toBe(0);
  });

  it('reste droit quand le capteur ne donne rien', () => {
    expect(deviceTilt({ beta: null, gamma: 10 }, 0)).toBe(FLAT_TILT);
  });
});

describe('agitation du téléphone', () => {
  it('mesure la force sans la pesanteur', () => {
    expect(motionForce({ x: 3, y: 4, z: 0 }, null)).toBe(5);
    expect(motionForce(null, { x: 0, y: 0, z: 9.81 })).toBe(0);
    expect(motionForce({ x: null, y: null, z: null }, { x: 0, y: 0, z: 29.81 })).toBeCloseTo(20);
    expect(motionForce(null, null)).toBe(0);
  });

  it('reconnaît trois secousses fortes en peu de temps', () => {
    const fort = SHAKE_FORCE + 1;
    const secousses = [
      { t: 0, force: fort },
      { t: 300, force: 2 },
      { t: 500, force: fort },
      { t: 700, force: 1 },
      { t: 900, force: fort },
    ];
    expect(isStrongShake(secousses, 1000)).toBe(true);
    // Sans retombée sous le seuil entre deux mesures fortes, c'est la même secousse.
    expect(
      isStrongShake(
        secousses.filter((s) => s.t !== 700),
        1000,
      ),
    ).toBe(false);
    // Trop étalées dans le temps : ce n'est pas une agitation.
    expect(isStrongShake(secousses, 2000)).toBe(false);
    // Des mouvements doux ne comptent pas.
    expect(
      isStrongShake(
        [
          { t: 0, force: 3 },
          { t: 1, force: 3 },
          { t: 2, force: 3 },
        ],
        10,
      ),
    ).toBe(false);
  });

  it('ne compte qu’une secousse pour un seul à-coup, mesuré plusieurs fois', () => {
    const fort = SHAKE_FORCE + 1;
    // Un téléphone posé sèchement : 4 mesures fortes d'affilée, à 60 Hz.
    const pose = [0, 16, 33, 50].map((t) => ({ t, force: fort }));
    expect(isStrongShake(pose, 60)).toBe(false);
    // Le même à-coup qui retombe un instant sous le seuil ne compte pas deux fois.
    const rebond = [
      { t: 0, force: fort },
      { t: 16, force: 2 },
      { t: 33, force: fort },
      { t: 50, force: 2 },
      { t: 66, force: fort },
    ];
    expect(isStrongShake(rebond, 70)).toBe(false);
    // De vrais allers-retours, espacés : trois secousses.
    expect(
      isStrongShake(
        rebond.map((s) => ({ ...s, t: s.t * 10 })),
        700,
      ),
    ).toBe(true);
  });

  it('oublie les mesures trop anciennes', () => {
    expect(
      recentSamples(
        [
          { t: 0, force: 1 },
          { t: 1500, force: 1 },
        ],
        2000,
      ),
    ).toEqual([{ t: 1500, force: 1 }]);
  });
});
