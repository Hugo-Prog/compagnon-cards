import { describe, expect, it } from 'vitest';
import {
  clampView,
  coverScale,
  initialView,
  MAX_ZOOM,
  moveView,
  outputSize,
  sourceRect,
  zoomView,
} from './crop-geometry';

// Une image en paysage, un cadre presque carré (une moitié d'écran de téléphone).
const image = { width: 2000, height: 1000 };
const frame = { width: 400, height: 400 };

describe('géométrie du recadrage', () => {
  it('part d’une image qui couvre tout juste le cadre, centrée', () => {
    expect(coverScale(image, frame)).toBe(0.4);
    // Affichée en 800 × 400 : 200 pixels dépassent de chaque côté.
    expect(initialView(image, frame)).toEqual({ zoom: 1, x: -200, y: 0 });
    expect(sourceRect(initialView(image, frame), image, frame)).toEqual({
      x: 500,
      y: 0,
      width: 1000,
      height: 1000,
    });
  });

  it('déplace l’image sans jamais laisser de bord vide', () => {
    const depart = initialView(image, frame);
    expect(moveView(depart, 150, 0, image, frame)).toMatchObject({ x: -50, y: 0 });
    expect(moveView(depart, 999, 999, image, frame)).toMatchObject({ x: 0, y: 0 });
    expect(moveView(depart, -999, -999, image, frame)).toMatchObject({ x: -400, y: 0 });
  });

  it('zoome autour du centre du cadre, entre 1 et le maximum', () => {
    const depart = initialView(image, frame);
    const proche = zoomView(depart, 2, image, frame);
    // Le centre du cadre montre toujours le même point de l'image.
    const centre = (v: typeof depart) => {
      const r = sourceRect(v, image, frame);
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
    expect(centre(proche)).toEqual(centre(depart));
    expect(sourceRect(proche, image, frame).width).toBe(500);
    expect(zoomView(depart, 99, image, frame).zoom).toBe(MAX_ZOOM);
    expect(clampView({ zoom: 0.2, x: 50, y: 50 }, image, frame)).toEqual({
      zoom: 1,
      x: 0,
      y: 0,
    });
  });

  it('donne une image recadrée à la taille réelle de la moitié, plafonnée', () => {
    expect(outputSize({ width: 412, height: 395 }, 2)).toEqual({ width: 824, height: 790 });
    expect(outputSize({ width: 1280, height: 375 }, 2)).toEqual({ width: 1600, height: 469 });
    expect(outputSize({ width: 300, height: 900 }, 3)).toEqual({ width: 533, height: 1600 });
  });
});
