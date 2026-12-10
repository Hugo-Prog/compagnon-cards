import { Dexie, type EntityTable } from 'dexie';
import type { SetInfo } from '../../domain/sets/set-info';

/** Ligne de la table `meta` : petites valeurs techniques (dates de téléchargement…). */
export interface MetaRecord {
  key: string;
  value: string;
}

export const DATABASE_NAME = 'compagnon-cards';

/**
 * Base IndexedDB de l'appli. Chaque changement de structure ajoute une version
 * (`this.version(n)`) avec sa migration, et un test qui la vérifie.
 */
export class CompagnonDatabase extends Dexie {
  sets!: EntityTable<SetInfo, 'code'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor(name: string = DATABASE_NAME) {
    super(name);
    // Version 1 : extensions (clé : code) et métadonnées.
    this.version(1).stores({
      sets: 'code, releasedAt',
      meta: 'key',
    });
  }
}
