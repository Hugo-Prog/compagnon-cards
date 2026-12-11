import type { Card } from '../../domain/cards/card';

/** Port : source distante des cartes d'une extension. */
export interface CardCatalog {
  /** Toutes les cartes de l'extension, en français quand l'impression existe. */
  fetchSetCards(setCode: string): Promise<Card[]>;
}
