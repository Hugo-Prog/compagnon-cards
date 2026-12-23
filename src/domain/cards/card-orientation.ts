import { frontTypeLine, type Card } from './card';
import { isArtCard } from './card-faces';

/*
 * Le sens des cartes. Décision de Hugo (22 décembre 2026) : toutes les cartes restent
 * affichées en portrait, et la fiche d'une carte propose de tourner celles qui se lisent
 * couchées. Scryfall sert en effet toutes ses images en portrait, y compris celles des cartes
 * imprimées en paysage : leur dessin et leur texte y sont sur le côté.
 *
 * Rien, dans les données de Scryfall, ne donne le sens d'une carte : la règle s'appuie sur sa
 * disposition (`layout`), vérifiée sur les cartes réelles le 23 décembre 2026 (fichier groupé
 * « default cards » du 22 décembre, hors dépôt), et sur une image réelle de chaque sorte pour
 * le sens du quart de tour :
 * - `art_series` (2 841 cartes) : beaucoup d'illustrations en paysage imprimées couchées,
 *   haut à gauche. Scryfall ne dit pas lesquelles : toutes les cartes d'art peuvent se tourner ;
 * - `split` (351 cartes : cartes partagées, à fusion, pièces de Duskmourn) : les moitiés se
 *   lisent haut à gauche. Avec le mot-clé « Aftermath » (97 cartes), la moitié du haut est
 *   droite et celle du bas couchée dans l'autre sens, haut à droite ;
 * - `planar` (394 cartes : plans et phénomènes) : haut à gauche ;
 * - `battle` : décrite par la documentation de Scryfall (« Battle-type cards »), mais portée
 *   par aucune carte à cette date. Les 54 batailles réelles ont la disposition `transform`, et
 *   deux cartes d'essai `normal` : elles se reconnaissent au type « Battle » de leur face
 *   avant, seule face couchée (haut à gauche) ; leur verso est en portrait.
 * Les autres dispositions sont en portrait (`scheme`, `vanguard`, `saga`, `class`, `case`,
 * `leveler`, `adventure`, `prepare`, `mutate`…). Une carte `flip` se lit après un demi-tour,
 * pas un quart : elle n'est pas concernée.
 */

/** Le quart de tour qui met une carte couchée à l'endroit : vers la droite ou vers la gauche. */
export type QuarterTurn = 'horaire' | 'antihoraire';

/** Dispositions de Scryfall dont la carte entière se lit couchée, haut à gauche. */
const SIDEWAYS_LAYOUTS: ReadonlySet<string> = new Set(['split', 'planar']);

/** Vrai pour une bataille : sa disposition, ou le type de sa face avant. */
function isBattle(card: Pick<Card, 'layout' | 'typeLine' | 'faces'>): boolean {
  return card.layout === 'battle' || /\bBattle\b/.test(frontTypeLine(card));
}

/**
 * Le quart de tour à proposer pour la face montrée d'une carte (la face avant par défaut), ou
 * `undefined` si elle se lit en portrait. Toutes les cartes d'art en ont un, faute de savoir
 * lesquelles sont en paysage ; le verso d'une bataille, en portrait, n'en a pas.
 */
export function quarterTurn(
  card: Pick<Card, 'layout' | 'typeLine' | 'faces' | 'keywords'>,
  faceIndex = 0,
): QuarterTurn | undefined {
  if (isArtCard(card)) return 'horaire';
  if (card.layout === 'split' && card.keywords.includes('Aftermath')) return 'antihoraire';
  if (SIDEWAYS_LAYOUTS.has(card.layout)) return 'horaire';
  if (isBattle(card) && faceIndex === 0) return 'horaire';
  return undefined;
}

/** Vrai si la carte peut se tourner dans sa fiche (au moins sa face avant se lit couchée). */
export function canRotate(card: Pick<Card, 'layout' | 'typeLine' | 'faces' | 'keywords'>): boolean {
  return quarterTurn(card) !== undefined;
}
