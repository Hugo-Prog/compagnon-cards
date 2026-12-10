import type { SetInfo } from '../../domain/sets/set-info';

/** Liste d'extensions gardée en local, avec la date de son téléchargement. */
export interface CachedSets {
  sets: SetInfo[];
  fetchedAt: Date;
}

/** Port : stockage local de la liste des extensions. */
export interface SetCache {
  read(): Promise<CachedSets | null>;
  /** Remplace entièrement la liste gardée en local. */
  write(entry: CachedSets): Promise<void>;
}
