/*
 * L'inclinaison du sachet : il penche vers le pointeur de la souris (ordinateur) ou suit
 * l'inclinaison du téléphone (capteur d'orientation), et une forte agitation du téléphone se
 * reconnaît. Fonctions pures, sans navigateur : l'écran leur passe les mesures et pose le
 * résultat en variables CSS. Tout cela est coupé quand on réduit les animations.
 */

/** L'inclinaison du sachet, en degrés, et la place du reflet sur ses soudures (0 à 100 %). */
export interface Tilt {
  /** Rotation autour de l'axe horizontal : positif, le haut du sachet vient vers soi. */
  rotateX: number;
  /** Rotation autour de l'axe vertical : positif, le bord droit recule. */
  rotateY: number;
  /** Place du reflet, de la gauche (0) à la droite (100). */
  glare: number;
}

/** Le sachet au repos : droit, reflet au milieu. */
export const FLAT_TILT: Tilt = { rotateX: 0, rotateY: 0, glare: 50 };

/** Inclinaison la plus forte vers le pointeur, en degrés (maquette « Survol »). */
export const MAX_POINTER_TILT = 14;
/** Inclinaison la plus forte avec le téléphone, en degrés (maquette « Incliner »). */
export const MAX_DEVICE_TILT = 22;
/** Angle du téléphone (degrés) qui donne l'inclinaison la plus forte. */
export const DEVICE_RANGE = 30;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Arrondi au dixième : de quoi garder des variables CSS courtes. */
const tenth = (value: number) => Math.round(value * 10) / 10 || 0;

/**
 * L'inclinaison vers le pointeur : le sachet penche du côté où se trouve la souris, d'autant
 * plus qu'elle est près du bord. Hors du rectangle, il garde l'inclinaison du bord.
 */
export function pointerTilt(
  point: { x: number; y: number },
  rect: { left: number; top: number; width: number; height: number },
): Tilt {
  if (rect.width <= 0 || rect.height <= 0) return FLAT_TILT;
  // Position relative, de -1 (gauche, haut) à 1 (droite, bas).
  const rx = clamp(((point.x - rect.left) / rect.width) * 2 - 1, -1, 1);
  const ry = clamp(((point.y - rect.top) / rect.height) * 2 - 1, -1, 1);
  return {
    rotateX: tenth(-ry * MAX_POINTER_TILT),
    rotateY: tenth(rx * MAX_POINTER_TILT),
    glare: tenth((rx + 1) * 50),
  };
}

/**
 * L'inclinaison avec le téléphone, d'après le capteur d'orientation : `gamma` penche de gauche
 * à droite (-90 à 90°), `beta` d'avant en arrière (-180 à 180°). `restBeta` est la position de
 * repos (la première mesure : on tient rarement son téléphone à plat), pour ne compter que le
 * mouvement. Une mesure absente (capteur muet) laisse le sachet droit.
 */
export function deviceTilt(
  reading: { beta: number | null; gamma: number | null },
  restBeta: number,
): Tilt {
  const { beta, gamma } = reading;
  if (beta === null || gamma === null) return FLAT_TILT;
  const side = clamp(gamma / DEVICE_RANGE, -1, 1);
  const front = clamp((beta - restBeta) / DEVICE_RANGE, -1, 1);
  return {
    rotateX: tenth(-front * MAX_DEVICE_TILT * 0.5),
    rotateY: tenth(side * MAX_DEVICE_TILT),
    glare: tenth((side + 1) * 50),
  };
}

/** Une mesure d'accélération du téléphone : sa force (m/s², sans la pesanteur) et son temps (ms). */
export interface MotionSample {
  t: number;
  force: number;
}

/** Au-delà de cette accélération (m/s², pesanteur retirée), le téléphone est secoué. */
export const SHAKE_FORCE = 14;
/** Il faut autant de secousses fortes… */
export const SHAKE_PEAKS = 3;
/** … dans cette durée (ms) pour parler d'agitation forte. */
export const SHAKE_WINDOW_MS = 1200;

/**
 * La force d'une mesure d'accélération. Avec `acceleration` (pesanteur déjà retirée), sa
 * norme ; sinon, avec `accelerationIncludingGravity`, l'écart de sa norme à la pesanteur.
 */
export function motionForce(
  acceleration: { x: number | null; y: number | null; z: number | null } | null,
  withGravity: { x: number | null; y: number | null; z: number | null } | null,
): number {
  const norm = (v: { x: number | null; y: number | null; z: number | null }) =>
    Math.hypot(v.x ?? 0, v.y ?? 0, v.z ?? 0);
  if (acceleration && acceleration.x !== null) return norm(acceleration);
  if (withGravity && withGravity.x !== null) return Math.abs(norm(withGravity) - 9.81);
  return 0;
}

/**
 * Deux secousses comptées sont séparées d'au moins cette durée (ms). Les mesures arrivent
 * environ 60 fois par seconde : un seul à-coup en donne plusieurs au-delà du seuil, parfois
 * avec une petite retombée entre elles, et ne doit compter qu'une fois.
 */
export const SHAKE_PEAK_GAP_MS = 100;

/**
 * Vrai si les dernières mesures montrent une agitation forte : au moins `SHAKE_PEAKS`
 * secousses distinctes au-delà de `SHAKE_FORCE` pendant les `SHAKE_WINDOW_MS` dernières
 * millisecondes. Une secousse commence quand la force passe le seuil après être retombée
 * dessous, et au moins `SHAKE_PEAK_GAP_MS` après la précédente : des mesures fortes d'affilée
 * (un téléphone posé un peu sèchement) ne font qu'une secousse.
 */
export function isStrongShake(samples: readonly MotionSample[], now: number): boolean {
  let peaks = 0;
  let above = false;
  let lastPeak = Number.NEGATIVE_INFINITY;
  for (const sample of [...samples].sort((a, b) => a.t - b.t)) {
    if (now - sample.t > SHAKE_WINDOW_MS) continue;
    const strong = sample.force >= SHAKE_FORCE;
    if (strong && !above && sample.t - lastPeak >= SHAKE_PEAK_GAP_MS) {
      peaks += 1;
      lastPeak = sample.t;
    }
    above = strong;
  }
  return peaks >= SHAKE_PEAKS;
}

/** Les mesures encore utiles : celles de la fenêtre d'agitation. */
export function recentSamples(samples: readonly MotionSample[], now: number): MotionSample[] {
  return samples.filter((s) => now - s.t <= SHAKE_WINDOW_MS);
}
