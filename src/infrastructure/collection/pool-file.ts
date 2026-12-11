import { z } from 'zod';
import type { ImportedPool, PoolFileCodec } from '../../application/ports/pool-file-codec';
import type { Pool } from '../../domain/collection/pool';

/**
 * Fichier d'export d'un lot (JSON), pour le sauvegarder ou le passer d'un appareil à l'autre.
 * Il ne contient que des identifiants de cartes, des quantités et des numéros de collection :
 * aucune donnée de carte, aucun prix.
 */
export const POOL_FILE_FORMAT = 'compagnon-cards/lot';
export const POOL_FILE_VERSION = 1;

const poolFileSchema = z.object({
  format: z.literal(POOL_FILE_FORMAT),
  version: z.literal(POOL_FILE_VERSION),
  name: z.string().max(200),
  set: z.string().min(1).max(20),
  origin: z.enum(['real', 'virtual']),
  cards: z
    .array(
      z.object({
        cardId: z.string().min(1).max(100),
        qty: z.number().int().positive().max(999),
        collectorNumber: z.string().max(20).optional(),
      }),
    )
    .max(5000),
});

/** Le fichier choisi n'est pas un lot de Compagnon Cards lisible. */
export class InvalidPoolFileError extends Error {
  constructor(detail: string) {
    super(`Fichier de lot illisible : ${detail}`);
    this.name = 'InvalidPoolFileError';
  }
}

/** Écrit le fichier d'un lot ; les numéros de collection aident à le relire à la main. */
export function writePoolFile(
  pool: Pool,
  collectorNumbers: ReadonlyMap<string, string> = new Map(),
): string {
  const file = {
    format: POOL_FILE_FORMAT,
    version: POOL_FILE_VERSION,
    name: pool.name,
    set: pool.set,
    origin: pool.origin,
    cards: pool.cards.map(({ cardId, qty }) => {
      const collectorNumber = collectorNumbers.get(cardId);
      return collectorNumber === undefined ? { cardId, qty } : { cardId, qty, collectorNumber };
    }),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Lit un fichier de lot ; lève InvalidPoolFileError s'il est abîmé ou d'un autre format. */
export function readPoolFile(text: string): ImportedPool {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InvalidPoolFileError('ce n’est pas du JSON');
  }
  const parsed = poolFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new InvalidPoolFileError(z.prettifyError(parsed.error));
  }
  const { name, set, origin, cards } = parsed.data;
  return {
    name,
    set: set.toLowerCase(),
    origin,
    cards: cards.map(({ cardId, qty }) => ({ cardId, qty })),
  };
}

/** Adaptateur : réalise le port PoolFileCodec. */
export const jsonPoolFiles: PoolFileCodec = { write: writePoolFile, read: readPoolFile };
