import { Dexie, type EntityTable } from 'dexie';
import type { Card, Color } from '../../domain/cards/card';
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
  /**
   * Version des adresses des images gardées (`OFFLINE_IMAGE_FORMAT`). Absente d'une ligne
   * écrite avant la 0.4.0-beta.2 (images JPEG) : l'extension est alors à retélécharger.
   * Champ facultatif et non indexé, lu tel quel comme la version du format des cartes dans
   * `meta` : il ne demande ni nouvelle version de la base ni réécriture des lignes.
   */
  imageFormat?: number;
}

/**
 * Image de fond choisie sur l'appareil, pour une extension (clé : son code, « spm »). Version 7 ;
 * avant la version 8, la clé pouvait être une ancienne ambiance (« toile », « cosmos »).
 */
export interface BackgroundRecord {
  key: string;
  type: string;
  bytes: ArrayBuffer;
  updatedAt: string;
}

/** Lot de cartes tel qu'il est rangé : dates en texte ISO, identifiants de cartes seulement. */
export interface PoolRecord {
  schemaVersion: number;
  id: string;
  name: string;
  set: string;
  /** Extensions complémentaires ; absent avant la version 5 de la base. */
  extraSets?: string[];
  origin: 'real' | 'virtual';
  /** Graine de l'ouverture d'un lot simulé (schéma 3, version 9 de la base) ; facultative. */
  seed?: string;
  createdAt: string;
  updatedAt: string;
  cards: { cardId: string; qty: number }[];
}

/** Deck gardé tel qu'il est rangé : dates en texte ISO, identifiants de cartes seulement. */
export interface DeckRecord {
  schemaVersion: number;
  id: string;
  name: string;
  set: string;
  poolIds: string[];
  createdAt: string;
  updatedAt: string;
  cards: { cardId: string; qty: number }[];
  /** Schéma 2 : exemplaires mis de côté en constituant le deck. */
  gathered?: { cardId: string; qty: number }[];
  /** Schéma 2 : couleurs des terrains de base mis de côté. */
  gatheredBasics?: Color[];
}

/** Symbole de mana ou d'action (« {R} », « {T} ») et l'adresse de son icône. */
export interface SymbolRecord {
  symbol: string;
  svgUri: string;
}

export const DATABASE_NAME = 'compagnon-cards';

/**
 * Les anciennes clés d'images de fond (les ambiances dessinées d'avant les fiches de style) et
 * l'extension qui les remplace : « toile » (Spider-Man et Marvel) devient « spm », « cosmos »
 * (Star Trek) devient « trk », comme dans la migration des Réglages (`appearance.ts`).
 */
export const LEGACY_BACKGROUND_KEYS: Readonly<Record<string, string>> = {
  toile: 'spm',
  cosmos: 'trk',
};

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
  pools!: EntityTable<PoolRecord, 'id'>;
  decks!: EntityTable<DeckRecord, 'id'>;
  backgrounds!: EntityTable<BackgroundRecord, 'key'>;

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
    // Version 3 (v0.3) : lots de cartes (« Mes cartes »), index par extension.
    // Ajout d'une table seulement : rien ne change pour les données existantes.
    this.version(3).stores({
      pools: 'id, set',
    });
    // Version 4 (v0.3) : decks gardés, index par extension. Ajout d'une table seulement.
    this.version(4).stores({
      decks: 'id, set',
    });
    // Version 5 (v0.3) : lots multi-extensions. Chaque lot reçoit une liste vide
    // d'extensions complémentaires et passe au schéma 2 ; ses cartes ne changent pas.
    this.version(5)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<PoolRecord>('pools')
          .toCollection()
          .modify((pool) => {
            pool.extraSets ??= [];
            pool.schemaVersion = 2;
          }),
      );
    // Version 6 (v0.4) : constituer un deck avec ses vraies cartes. Chaque deck reçoit des
    // listes vides de cartes mises de côté et passe au schéma 2 ; ses cartes ne changent pas.
    this.version(6)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<DeckRecord>('decks')
          .toCollection()
          .modify((deck) => {
            deck.gathered ??= [];
            deck.gatheredBasics ??= [];
            deck.schemaVersion = 2;
          }),
      );
    // Version 7 (v0.4) : images de fond de l'écran de partie, choisies sur l'appareil.
    // Ajout d'une table seulement : rien ne change pour les données existantes.
    this.version(7).stores({
      backgrounds: 'key',
    });
    // Version 8 (v0.4) : fin des ambiances dessinées. L'image gardée sous « toile » passe sous
    // « spm », celle sous « cosmos » sous « trk », sauf si l'extension a déjà sa propre image :
    // celle-ci est gardée et l'ancienne est simplement supprimée. Les anciennes clés disparaissent.
    this.version(8)
      .stores({})
      .upgrade(async (tx) => {
        const backgrounds = tx.table<BackgroundRecord, string>('backgrounds');
        for (const [legacy, code] of Object.entries(LEGACY_BACKGROUND_KEYS)) {
          const image = await backgrounds.get(legacy);
          if (!image) continue;
          if ((await backgrounds.get(code)) === undefined) {
            await backgrounds.put({ ...image, key: code });
          }
          await backgrounds.delete(legacy);
        }
      });
    // Version 9 (v0.5) : scellé simulé. Les lots passent au schéma 3, qui permet de garder la
    // graine de l'ouverture d'un lot simulé ; un lot existant n'en a pas (il n'a pas été ouvert
    // dans l'appli). Ses cartes et ses extensions ne changent pas.
    this.version(9)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<PoolRecord>('pools')
          .toCollection()
          .modify((pool) => {
            pool.extraSets ??= [];
            pool.schemaVersion = 3;
          }),
      );
  }
}
