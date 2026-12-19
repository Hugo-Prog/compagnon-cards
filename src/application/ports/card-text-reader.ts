import type { ReadLine } from '../../domain/scan/card-scan';

/** Étape de la lecture : charger le lecteur (la première fois), puis lire la photo. */
export type ReadingStage = 'chargement' | 'lecture';

/** Lit le texte d'une photo, ligne par ligne, avec la position de chaque mot. */
export interface CardTextReader {
  read(image: Blob, onProgress?: (ratio: number, stage: ReadingStage) => void): Promise<ReadLine[]>;
}
