import type { Pool, PoolEntry, PoolOrigin } from '../../domain/collection/pool';

/** Contenu d'un fichier de lot relu. */
export interface ImportedPool {
  name: string;
  set: string;
  /** Extensions complémentaires (absentes d'un fichier de la version 1). */
  extraSets: string[];
  origin: PoolOrigin;
  cards: PoolEntry[];
}

/** Port : écrit et relit le fichier d'export d'un lot (JSON). */
export interface PoolFileCodec {
  write(pool: Pool, collectorNumbers?: ReadonlyMap<string, string>): string;
  /** Lève une erreur si le fichier est abîmé ou d'un autre format. */
  read(text: string): ImportedPool;
}
