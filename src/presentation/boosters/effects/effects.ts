import type { ComponentType } from 'react';
import { GESTURE_EFFECTS, type OpeningEffect } from '../../../domain/boosters/opening-effects';
import { SIGNATURE_OPENINGS } from '../../../domain/sets/set-style';
import {
  ChargeLayers,
  ComicLayers,
  CrystalLayers,
  CutLayers,
  DematerializeLayers,
  ManaLayers,
  PullLayers,
  ScrollLayers,
  SealLayers,
  ShakeLayers,
  SlingLayers,
  TearLayers,
  type EffectLayersProps,
} from './effect-layers';

/*
 * Le registre des effets d'ouverture d'un booster simulé. Un effet = son nom (celui du
 * domaine, `OpeningEffect`), un libellé pour l'annonce aux lecteurs d'écran, sa durée et le
 * composant de ses décors ; son animation est en CSS (classe `ouverture--<nom>`), réglée sur la
 * durée (`--duree`). Pour ajouter un effet : son nom dans le domaine (`GESTURE_EFFECTS` ou
 * `SIGNATURE_OPENINGS`), une entrée ici (TypeScript la réclame), ses règles CSS.
 */

/** Ce qu'il faut pour jouer un effet. */
export interface OpeningEffectDefinition {
  name: OpeningEffect;
  /** Ce que voit l'écran, en quelques mots, pour l'annonce aux lecteurs d'écran. */
  label: string;
  /** Durée de l'effet, en millisecondes (entre `MIN_EFFECT_MS` et `MAX_EFFECT_MS`). */
  duration: number;
  /** Les décors de l'effet, posés au-dessus du sachet. */
  Layers: ComponentType<EffectLayersProps>;
}

/** Un effet dure au moins… */
export const MIN_EFFECT_MS = 1500;
/** … et au plus… */
export const MAX_EFFECT_MS = 3000;
/** Animations réduites : chaque effet devient un simple fondu, aussi court. */
export const FADE_EFFECT_MS = 800;
/** L'effet « charge » quand l'appui long a déjà rempli l'anneau : seulement l'éclat. */
export const CHARGED_EFFECT_MS = 1500;

/** Tous les effets du registre, chacun une fois (la dématérialisation est aussi une signature). */
export const ALL_OPENING_EFFECTS: readonly OpeningEffect[] = [
  ...new Set<OpeningEffect>([...GESTURE_EFFECTS, ...SIGNATURE_OPENINGS]),
];

export const OPENING_EFFECTS: Readonly<Record<OpeningEffect, OpeningEffectDefinition>> = {
  tirer: {
    name: 'tirer',
    label: 'La soudure s’ouvre comme une fermeture éclair, le haut se rabat',
    duration: 2400,
    Layers: PullLayers,
  },
  couper: {
    name: 'couper',
    label: 'Un trait de lumière coupe le haut, qui s’envole',
    duration: 2200,
    Layers: CutLayers,
  },
  arracher: {
    name: 'arracher',
    label: 'Le sachet se déchire en travers et éclate',
    duration: 2400,
    Layers: TearLayers,
  },
  dematerialisation: {
    name: 'dematerialisation',
    label: 'Le sachet se dissout dans une ligne de lumière',
    duration: 2600,
    Layers: DematerializeLayers,
  },
  fronde: {
    name: 'fronde',
    label: 'Le sachet file vers le haut, les cartes retombent',
    duration: 2600,
    Layers: SlingLayers,
  },
  charge: {
    name: 'charge',
    label: 'Un contour de lumière se remplit, puis le sachet éclate',
    duration: 2400,
    Layers: ChargeLayers,
  },
  secouer: {
    name: 'secouer',
    label: 'Le sachet tremble et lâche des étincelles, puis le haut saute',
    duration: 2600,
    Layers: ShakeLayers,
  },
  sceau: {
    name: 'sceau',
    label: 'Le sceau de cire éclate, le haut s’ouvre',
    duration: 2200,
    Layers: SealLayers,
  },
  bd: {
    name: 'bd',
    label: 'Case de bande dessinée : « CRAC ! », le haut saute',
    duration: 2600,
    Layers: ComicLayers,
  },
  parchemin: {
    name: 'parchemin',
    label: 'Un sceau doré se fend, le sachet s’enroule comme un parchemin',
    duration: 2800,
    Layers: ScrollLayers,
  },
  cristal: {
    name: 'cristal',
    label: 'Une gaine de cristal couvre le sachet et vole en éclats',
    duration: 2800,
    Layers: CrystalLayers,
  },
  'cinq-couleurs': {
    name: 'cinq-couleurs',
    label: 'Cinq orbes de couleur tournent et se rejoignent dans un éclair',
    duration: 2800,
    Layers: ManaLayers,
  },
};

/** La durée d'un effet : un fondu quand on réduit les animations, l'éclat seul après une charge. */
export function effectDuration(
  effect: OpeningEffect,
  options: { motion: boolean; charged?: boolean },
): number {
  if (!options.motion) return FADE_EFFECT_MS;
  if (effect === 'charge' && options.charged === true) return CHARGED_EFFECT_MS;
  return OPENING_EFFECTS[effect].duration;
}
