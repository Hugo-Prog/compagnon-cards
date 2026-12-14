import type { Card } from '../../domain/cards/card';

/** Port : source distante des cartes d'une extension. */
export interface CardCatalog {
  /**
   * Toutes les cartes de l'extension, en français quand l'impression existe, suivies
   * de celles de ses extensions bonus (cartes qui sortent aussi de ses boosters).
   */
  fetchSetCards(setCode: string, bonusSetCodes?: readonly string[]): Promise<Card[]>;
}
