import { describe, expect, it } from 'vitest';
import { recognizeGesture, type PointerSample, type SachetRect } from './gestures';

/** Un sachet de 200 × 300 pixels, posé à (100, 100). */
const sachet: SachetRect = { left: 100, top: 100, width: 200, height: 300 };

/** Un tracé en ligne droite de `de` à `a`, en `ms` millisecondes, en `pas` points. */
function trace(de: [number, number], a: [number, number], ms = 200, pas = 10): PointerSample[] {
  return Array.from({ length: pas + 1 }, (_, i) => ({
    x: de[0] + ((a[0] - de[0]) * i) / pas,
    y: de[1] + ((a[1] - de[1]) * i) / pas,
    t: (ms * i) / pas,
  }));
}

/** Des allers-retours horizontaux au milieu du sachet. */
function secousse(allersRetours: number, msParMouvement = 120): PointerSample[] {
  const points: PointerSample[] = [{ x: 200, y: 250, t: 0 }];
  for (let i = 0; i < allersRetours * 2; i++) {
    points.push({ x: i % 2 === 0 ? 260 : 140, y: 250, t: (i + 1) * msParMouvement });
  }
  return points;
}

describe('reconnaissance des gestes sur le sachet', () => {
  it('reconnaît un toucher et un appui long', () => {
    expect(recognizeGesture(trace([200, 250], [203, 252], 120), sachet)).toBe('toucher');
    expect(recognizeGesture([{ x: 200, y: 250, t: 0 }], sachet)).toBe('toucher');
    expect(recognizeGesture(trace([200, 250], [202, 250], 700), sachet)).toBe('appui-long');
  });

  it('distingue le glissement le long du haut de celui en travers', () => {
    expect(recognizeGesture(trace([110, 120], [290, 125]), sachet)).toBe('haut');
    // Juste au-dessus du sachet compte aussi comme le haut.
    expect(recognizeGesture(trace([290, 95], [110, 90]), sachet)).toBe('haut');
    expect(recognizeGesture(trace([110, 260], [290, 240]), sachet)).toBe('travers');
    // En diagonale, mais plus large que haut : en travers.
    expect(recognizeGesture(trace([110, 200], [290, 330]), sachet)).toBe('travers');
  });

  it('distingue le glissement vers le haut de la fronde', () => {
    expect(recognizeGesture(trace([200, 380], [205, 150]), sachet)).toBe('bas-haut');
    expect(recognizeGesture(trace([200, 200], [195, 330]), sachet)).toBe('fronde');
  });

  it('reconnaît une secousse : au moins trois allers-retours rapides', () => {
    expect(recognizeGesture(secousse(3), sachet)).toBe('secousse');
    expect(recognizeGesture(secousse(5), sachet)).toBe('secousse');
    // Deux allers-retours ne suffisent pas.
    expect(recognizeGesture(secousse(2), sachet)).not.toBe('secousse');
    // Trop lents : ce n'est plus une secousse.
    expect(recognizeGesture(secousse(3, 600), sachet)).not.toBe('secousse');
  });

  it('ne reconnaît rien d’un geste trop court, ni sans point ou sans sachet', () => {
    expect(recognizeGesture(trace([200, 250], [230, 260]), sachet)).toBeNull();
    expect(recognizeGesture([], sachet)).toBeNull();
    expect(recognizeGesture(trace([200, 250], [200, 250]), { ...sachet, width: 0 })).toBeNull();
  });
});
