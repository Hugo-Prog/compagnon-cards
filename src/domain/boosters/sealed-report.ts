import type { Card } from '../cards/card';
import type { OpenedCard } from './open-booster';

/*
 * Le bilan d'un scellé, une fois ses boosters ouverts : combien de cartes, et la bande des
 * rares et mythiques (les mythiques d'abord, puis les rares, chacune dans l'ordre des boosters).
 */

/** Une carte rare ou mythique du scellé, à montrer dans la bande du bilan. */
export interface SealedHighlight {
  /** Clé stable : le booster et la place de la carte dans ce booster. */
  key: string;
  cardId: string;
  foil: boolean;
}

export interface SealedReport {
  /** Nombre de cartes, tous boosters confondus. */
  cards: number;
  /** Nombre de boosters. */
  boosters: number;
  /** Les rares et mythiques, mythiques d'abord. */
  highlights: SealedHighlight[];
}

export function sealedReport(
  boosters: readonly (readonly OpenedCard[])[],
  cardOf: (cardId: string) => Pick<Card, 'rarity'> | undefined,
): SealedReport {
  const mythics: SealedHighlight[] = [];
  const rares: SealedHighlight[] = [];
  boosters.forEach((booster, b) => {
    booster.forEach((opened, i) => {
      const rarity = cardOf(opened.cardId)?.rarity;
      const highlight = {
        key: `${String(b)}-${String(i)}`,
        cardId: opened.cardId,
        foil: opened.foil,
      };
      if (rarity === 'mythic') mythics.push(highlight);
      else if (rarity === 'rare') rares.push(highlight);
    });
  });
  return {
    cards: boosters.reduce((sum, booster) => sum + booster.length, 0),
    boosters: boosters.length,
    highlights: [...mythics, ...rares],
  };
}
