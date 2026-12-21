import { seededRandom, shuffled, type Random } from '../recommendation/random';
import type { SignatureOpening } from '../sets/set-style';

/*
 * Les effets d'ouverture d'un booster simulé : quel geste donne quelle animation, et le plan
 * d'un scellé (l'effet que donneront « Ouvrir » et le toucher pour chacun des 6 boosters, et
 * le booster qui porte un sceau de cire). Fonctions pures ; le plan est tiré de la graine de
 * l'ouverture : la même graine redonne le même plan.
 */

/** Les gestes reconnus sur un sachet (voir `recognizeGesture`), et les 3 touchers du sceau. */
export type Gesture =
  /** Glisser le long du haut du sachet. */
  | 'haut'
  /** Glisser en travers du sachet. */
  | 'travers'
  /** Glisser de bas en haut. */
  | 'bas-haut'
  /** Tirer le sachet vers le bas, puis lâcher. */
  | 'fronde'
  /** Appuyer longtemps. */
  | 'appui-long'
  /** Toucher (ou cliquer) une fois. */
  | 'toucher'
  /** Secouer : au moins trois allers-retours rapides de gauche à droite (ou le téléphone). */
  | 'secousse'
  /** Les trois touchers sur le sceau d'un booster scellé. */
  | 'sceau';

/** Les effets donnés par un geste (hors signatures). */
export const GESTURE_EFFECTS = [
  'tirer',
  'couper',
  'arracher',
  'dematerialisation',
  'fronde',
  'charge',
  'secouer',
  'sceau',
] as const;
export type GestureEffect = (typeof GESTURE_EFFECTS)[number];

/** Un effet d'ouverture : celui d'un geste, ou une ouverture signature. */
export type OpeningEffect = GestureEffect | SignatureOpening;

/**
 * Les effets qu'« Ouvrir » ou le toucher peuvent donner au hasard, quand ce n'est pas la
 * signature (le sceau, lui, ne vient que du sceau).
 */
export const RANDOM_EFFECTS: readonly OpeningEffect[] = [
  'tirer',
  'couper',
  'arracher',
  'dematerialisation',
  'fronde',
  'charge',
  'secouer',
];

/** Nombre de boosters d'un scellé dont le plan est tiré. */
export const PLAN_BOOSTERS = 6;
/** Au moins autant de signatures dans un scellé de 6 boosters. */
export const MIN_SIGNATURES = 2;
/** Chance qu'un autre booster ait aussi la signature. */
export const SIGNATURE_CHANCE = 1 / 4;
/** Chance qu'un booster porte un sceau de cire (environ un sur six). */
export const SEAL_CHANCE = 1 / 6;
/** Nombre de touchers sur le sceau pour le briser. */
export const SEAL_TOUCHES = 3;

/** Ce qui est prévu pour un booster du scellé. */
export interface BoosterPlan {
  /** L'effet que donnent « Ouvrir » et le toucher (hors sceau) sur ce booster. */
  effect: OpeningEffect;
  /** Le booster porte un sceau de cire : les touchers vont au sceau (`SEAL_TOUCHES`). */
  seal: boolean;
}

/** Au moins autant de signatures pour `count` boosters : 2 sur 6, au prorata sinon. */
export function minSignatures(count: number): number {
  return Math.min(count, Math.ceil((count * MIN_SIGNATURES) / PLAN_BOOSTERS));
}

/**
 * Le plan d'un scellé, tiré de la graine. Pour chaque booster :
 * - le tout premier booster jamais ouvert dans l'extension sur cet appareil (`firstEver`) a la
 *   signature, et pas de sceau (pour que le toucher la montre aussi) ;
 * - les autres ont la signature une fois sur quatre, sinon un effet au hasard parmi
 *   `RANDOM_EFFECTS` ;
 * - au moins `minSignatures` boosters ont la signature (2 sur 6) : s'il en manque, des boosters
 *   tirés au hasard la prennent ;
 * - environ un booster sur six porte un sceau de cire.
 * La même graine (avec la même signature et le même `firstEver`) donne le même plan.
 */
export function sealedPlan(
  seed: string,
  signature: SignatureOpening,
  options: { firstEver?: boolean; count?: number } = {},
): BoosterPlan[] {
  const count = Math.max(1, Math.round(options.count ?? PLAN_BOOSTERS));
  const firstEver = options.firstEver === true;
  const random = seededRandom(`${seed}/plan`);
  const plan: BoosterPlan[] = Array.from({ length: count }, (_, i) => {
    // Chaque booster tire toujours ses trois nombres, pour que le plan des suivants ne dépende
    // pas du drapeau « premier booster ».
    const signed = random() < SIGNATURE_CHANCE;
    const other = pick(RANDOM_EFFECTS, random);
    const sealed = random() < SEAL_CHANCE;
    const first = firstEver && i === 0;
    return { effect: first || signed ? signature : other, seal: sealed && !first };
  });
  // Pas assez de signatures : des boosters tirés au hasard la prennent, jusqu'au minimum.
  const missing = () => minSignatures(count) - plan.filter((b) => b.effect === signature).length;
  const order = shuffledIndexes(count, seededRandom(`${seed}/signatures`));
  for (const index of order) {
    if (missing() <= 0) break;
    const booster = plan[index];
    if (booster && booster.effect !== signature) booster.effect = signature;
  }
  return plan;
}

/** Un élément tiré au hasard. */
function pick<T>(items: readonly T[], random: Random): T {
  const item = items[Math.min(items.length - 1, Math.floor(random() * items.length))];
  if (item === undefined) throw new Error('aucun élément à tirer');
  return item;
}

/** Les indices 0…n-1 dans un ordre tiré au hasard. */
function shuffledIndexes(n: number, random: Random): number[] {
  return shuffled(
    Array.from({ length: n }, (_, i) => i),
    random,
  );
}

/**
 * L'effet que donne un geste sur un booster :
 * - `haut` : `tirer` ou `couper`, au hasard ; `travers` : `arracher` ;
 * - `bas-haut` : `dematerialisation` ; `fronde` : `fronde` ; `appui-long` : `charge` ;
 * - `secousse` : `secouer` ; `sceau` (les 3 touchers sur le sceau) : `sceau` ;
 * - `toucher` et le bouton « Ouvrir » (`ouvrir`) : l'effet prévu par le plan du scellé.
 * Sur un booster scellé, un toucher compte pour le sceau : il n'ouvre rien seul (null) ; le
 * bouton « Ouvrir », lui, ouvre toujours.
 */
export function effectForGesture(
  gesture: Gesture | 'ouvrir',
  plan: BoosterPlan,
  random: Random,
): OpeningEffect | null {
  switch (gesture) {
    case 'haut':
      return random() < 0.5 ? 'tirer' : 'couper';
    case 'travers':
      return 'arracher';
    case 'bas-haut':
      return 'dematerialisation';
    case 'fronde':
      return 'fronde';
    case 'appui-long':
      return 'charge';
    case 'secousse':
      return 'secouer';
    case 'sceau':
      return 'sceau';
    case 'toucher':
      return plan.seal ? null : plan.effect;
    case 'ouvrir':
      return plan.effect;
  }
}

/** Ce que fait un geste sur un booster encore fermé. */
export type GestureOutcome =
  /** Le booster s'ouvre avec cet effet. */
  | { kind: 'ouvrir'; effect: OpeningEffect }
  /** Le sceau de cire se fissure : `touches` touchers reçus (moins que `SEAL_TOUCHES`). */
  | { kind: 'sceau'; touches: number }
  /** Rien ne se passe. */
  | { kind: 'rien' };

/**
 * Ce que fait un geste sur un booster, sceau compris. Sur un booster scellé, chaque toucher
 * fissure le sceau un peu plus (`sealTouches` touchers déjà reçus) ; au `SEAL_TOUCHES`-ième,
 * il se brise et le booster s'ouvre avec l'effet `sceau`. Les autres gestes, et le bouton
 * « Ouvrir », donnent l'effet de `effectForGesture`.
 */
export function gestureOutcome(
  gesture: Gesture | 'ouvrir',
  plan: BoosterPlan,
  sealTouches: number,
  random: Random,
): GestureOutcome {
  if (gesture === 'toucher' && plan.seal) {
    const touches = Math.max(0, Math.floor(sealTouches)) + 1;
    if (touches < SEAL_TOUCHES) return { kind: 'sceau', touches };
    return { kind: 'ouvrir', effect: 'sceau' };
  }
  const effect = effectForGesture(gesture, plan, random);
  return effect === null ? { kind: 'rien' } : { kind: 'ouvrir', effect };
}
