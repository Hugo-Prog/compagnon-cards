import type { Card } from '../../domain/cards/card';
import { recognizeCards, type ScanReport } from '../../domain/scan/card-scan';
import type { CardTextReader, ReadingStage } from '../ports/card-text-reader';

export type ScanCards = (input: {
  image: Blob;
  /** Cartes de l'extension du lot et de ses extensions complémentaires. */
  cards: readonly Card[];
  mainSet: string;
  onProgress?: (ratio: number, stage: ReadingStage) => void;
}) => Promise<ScanReport>;

/** Cas d'usage : lire une photo de cartes, puis reconnaître chaque carte. */
export function createScanCards(reader: CardTextReader): ScanCards {
  return async ({ image, cards, mainSet, onProgress }) =>
    recognizeCards(await reader.read(image, onProgress), cards, mainSet);
}
