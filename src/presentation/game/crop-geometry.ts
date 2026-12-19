/*
 * Géométrie du recadrage d'une image de fond : l'image, agrandie ou déplacée, doit toujours
 * couvrir tout le cadre (le cadre a les proportions d'une moitié d'écran de partie).
 * Mesures en pixels : ceux de l'image pour « image », ceux de l'écran pour le cadre et la vue.
 */

export interface Size {
  width: number;
  height: number;
}

/** Où est l'image dans le cadre : son agrandissement (1 = couvre tout juste) et son coin haut gauche. */
export interface CropView {
  zoom: number;
  x: number;
  y: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

export const MAX_ZOOM = 4;

/** L'échelle à laquelle l'image couvre tout juste le cadre. */
export function coverScale(image: Size, frame: Size): number {
  return Math.max(frame.width / image.width, frame.height / image.height);
}

/** Garde le zoom entre 1 et le maximum, et l'image sur tout le cadre : jamais de bord vide. */
export function clampView(view: CropView, image: Size, frame: Size): CropView {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom));
  const scale = coverScale(image, frame) * zoom;
  const minX = frame.width - image.width * scale;
  const minY = frame.height - image.height * scale;
  return {
    zoom,
    x: Math.min(0, Math.max(minX, view.x)),
    y: Math.min(0, Math.max(minY, view.y)),
  };
}

/** La vue de départ : l'image couvre le cadre, centrée. */
export function initialView(image: Size, frame: Size): CropView {
  const scale = coverScale(image, frame);
  return {
    zoom: 1,
    x: (frame.width - image.width * scale) / 2,
    y: (frame.height - image.height * scale) / 2,
  };
}

/** Déplace l'image, sans laisser de bord vide. */
export function moveView(view: CropView, dx: number, dy: number, image: Size, frame: Size) {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, image, frame);
}

/** Zoome en gardant immobile le point (cx, cy) du cadre : son centre, par défaut. */
export function zoomView(
  view: CropView,
  zoom: number,
  image: Size,
  frame: Size,
  cx = frame.width / 2,
  cy = frame.height / 2,
): CropView {
  const target = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const ratio = target / view.zoom;
  return clampView(
    { zoom: target, x: cx - (cx - view.x) * ratio, y: cy - (cy - view.y) * ratio },
    image,
    frame,
  );
}

/** La partie de l'image, en pixels de l'image, que montre le cadre. */
export function sourceRect(view: CropView, image: Size, frame: Size): Rect {
  const scale = coverScale(image, frame) * view.zoom;
  return {
    x: (0 - view.x) / scale,
    y: (0 - view.y) / scale,
    width: frame.width / scale,
    height: frame.height / scale,
  };
}

/**
 * La taille de l'image recadrée : celle de la moitié d'écran en pixels réels de l'appareil,
 * sans dépasser `max` pixels de côté (une image plus grande ne serait pas plus nette).
 */
export function outputSize(half: Size, pixelRatio: number, max = 1600): Size {
  const width = half.width * pixelRatio;
  const height = half.height * pixelRatio;
  const scale = Math.min(1, max / width, max / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
