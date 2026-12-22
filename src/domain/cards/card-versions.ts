import { compareCollectorNumbers } from '../boosters/printing';
import type { Card } from './card';

/*
 * Les versions d'une carte dans la galerie d'une extension.
 *
 * Une extension imprime souvent la même carte plusieurs fois : la version courante, puis, plus
 * loin dans la numérotation, des impressions qui n'en diffèrent que par la finition (brillante,
 * gravée, numérotée…) et qui n'existent parfois qu'en anglais. Pour jouer, ce sont les mêmes
 * cartes : mêmes règles, même illustration, même cadre. L'appli n'a aucun prix : la finition n'y
 * compte pas. La galerie n'en montre donc qu'une par défaut.
 *
 * Une vraie variante visuelle (cadre étendu, sans bordure, vitrine, ancien cadre, illustration
 * intégrale, sans texte…) reste une carte à part, comme deux terrains de base aux illustrations
 * différentes.
 */

/**
 * Effets de cadre qui ne décrivent qu'une finition : « etched » est le traitement brillant gravé
 * d'une carte dont le cadre et l'illustration ne changent pas. Ils ne font pas une autre version.
 */
const FINISH_EFFECTS: ReadonlySet<string> = new Set(['etched']);

/** Ce qui distingue deux versions d'une même carte. */
export type VersionTraits = Pick<
  Card,
  | 'set'
  | 'oracleId'
  | 'illustrationId'
  | 'frame'
  | 'frameEffects'
  | 'borderColor'
  | 'fullArt'
  | 'textless'
  | 'attractionLights'
>;

/**
 * Clé de « la même carte, même version » dans une extension : deux impressions qui la partagent
 * ont les mêmes règles (`oracleId`), la même illustration, le même cadre et ses mêmes effets, la
 * même bordure, et sont toutes deux en illustration intégrale ou non, avec ou sans texte.
 *
 * `undefined` : la carte ne se regroupe jamais, faute de savoir. C'est le cas sans `oracleId`
 * (carte réversible), sans illustration connue, sans bordure ou sans « illustration intégrale »
 * dite, et sans cadre : Scryfall donne toujours le cadre, son absence signale une carte gardée
 * avant que l'appli ne le retienne avec ses effets (une variante à cadre étendu y passerait pour
 * la version courante). Seuls les effets du cadre peuvent manquer : une carte sans effet n'en
 * dit aucun.
 */
export function versionKey(card: VersionTraits): string | undefined {
  if (
    card.oracleId === undefined ||
    card.illustrationId === undefined ||
    card.frame === undefined ||
    card.borderColor === undefined ||
    card.fullArt === undefined
  ) {
    return undefined;
  }
  const effects = [...new Set(card.frameEffects ?? [])]
    .filter((effect) => !FINISH_EFFECTS.has(effect))
    .sort();
  // Les variantes d'une attraction n'allument pas les mêmes numéros : elles ne se jouent pas
  // pareil, bien qu'elles partagent leur texte et leur illustration.
  const lights = [...(card.attractionLights ?? [])].sort((a, b) => a - b);
  return JSON.stringify([
    card.set.toLowerCase(),
    card.oracleId,
    card.illustrationId,
    card.frame,
    effects,
    card.borderColor,
    card.fullArt,
    card.textless === true,
    lights,
  ]);
}

/** Vrai si `a` représente mieux sa version que `b` : la française, sinon le plus petit numéro. */
function isBetter(a: Card, b: Card): boolean {
  const french = (card: Card) => card.lang === 'fr';
  return french(a) === french(b) ? compareCollectorNumbers(a, b) < 0 : french(a);
}

/**
 * Identifiants des impressions que la galerie masque par défaut : dans chaque groupe
 * d'impressions de la même version (voir `versionKey`), toutes sauf une. Celle qui reste est
 * l'impression française si elle existe, sinon celle au plus petit numéro de collection.
 *
 * Une impression que `keep` retient n'est jamais masquée : une carte que la personne possède
 * dans un lot, ou qu'elle a choisie, reste à l'écran. Le résultat ne dépend pas de l'ordre des
 * cartes.
 */
export function hiddenVersions(
  cards: readonly Card[],
  keep: (card: Card) => boolean = () => false,
): Set<string> {
  const groups = new Map<string, Card[]>();
  for (const card of cards) {
    const key = versionKey(card);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }
  const hidden = new Set<string>();
  for (const group of groups.values()) {
    const shown = group.reduce((best, card) => (isBetter(card, best) ? card : best));
    for (const card of group) {
      if (card.id !== shown.id && !keep(card)) hidden.add(card.id);
    }
  }
  return hidden;
}
