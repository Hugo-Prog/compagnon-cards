import { Dexie, type EntityTable } from 'dexie';
import type { Card } from '../../domain/cards/card';
import type { SetInfo } from '../../domain/sets/set-info';

/** Ligne de la table `meta` : petites valeurs techniques (dates de téléchargement…). */
export interface MetaRecord {
  key: string;
  value: string;
}

/** Extension gardée hors ligne (images comprises). Rempli à partir de la v0.2. */
export interface DownloadRecord {
  set: string;
  downloadedAt: string;
  imageCount: number;
  /** Place occupée par les images, en octets. */
  bytes: number;
}

/** Symbole de mana ou d'action (« {R} », « {T} ») et l'adresse de son icône. */
export interface SymbolRecord {
  symbol: string;
  svgUri: string;
}

export const DATABASE_NAME = 'compagnon-cards';

/**
 * Base IndexedDB de l'appli. Chaque changement de structure ajoute une version
 * (`this.version(n)`) avec sa migration, et un test qui la vérifie.
 */
export class CompagnonDatabase extends Dexie {
  sets!: EntityTable<SetInfo, 'code'>;
  meta!: EntityTable<MetaRecord, 'key'>;
  cards!: EntityTable<Card, 'id'>;
  downloads!: EntityTable<DownloadRecord, 'set'>;
  symbols!: EntityTable<SymbolRecord, 'symbol'>;

  constructor(name: string = DATABASE_NAME) {
    super(name);
    // Version 1 (v0.1) : extensions (clé : code) et métadonnées.
    this.version(1).stores({
      sets: 'code, releasedAt',
      meta: 'key',
    });
    // Version 2 (v0.2) : cartes (index par extension), téléchargements hors ligne,
    // symboles de mana. Ajout de tables seulement : les données de la version 1 restent.
    this.version(2).stores({
      cards: 'id, set',
      downloads: 'set',
      symbols: 'symbol',
    });
  }
}
